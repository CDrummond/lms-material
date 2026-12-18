/**
 * LMS-Material
 *
 * Copyright (c) 2018-2026 Craig Drummond <craig.p.drummond@gmail.com>
 * MIT license.
 */
'use strict';

const HOME_ROW_MOVE_DURATION = 200; // As for .home-row-move in style.css

Vue.component('lms-home-rows-dialog', {
    template: `
<v-dialog v-model="show" :width="550" persistent style="overflow:hidden" v-if="show">
 <v-card>
  <v-card-title>{{i18n("Home screen items")}}</v-card-title>
  <v-list-tile-sub-title style="padding-left:16px;padding-right:16px">{{i18n("Use drag'n'drop to change order. Other lists can be added from the toolbar of the list itself.")}}</v-list-tile-sub-title>
  <v-list class="dialog-main-list">
   <transition-group name="home-row" tag="div" id="home-rows-dialog-list">
   <v-list-tile v-for="(item, index) in shown" :key="item.id" v-if="!item.hidden" class="settings-list-thin-item" @dragstart.native="dragStart(item, $event)" @dragenter.native.prevent="" @dragend.native="dragEnd()" @dragover.native="dragOver(index, $event)" @drop.native="drop($event)" draggable v-bind:class="{'home-row-dragged':dragged==item}">
    <v-checkbox v-model="item.checked" style="display:flex" :id="'hrd-'+item.id">
     <template v-slot:label>
      <v-list-tile-avatar v-bind:class="{'dimmed':!item.checked}">
       <v-icon v-if="undefined!=item.icon">{{item.icon}}</v-icon>
       <img v-else-if="item.svg" class="svg-img" :src="item.svg | svgIcon(darkUi)"></img>
      </v-list-tile-avatar>
      <v-list-tile-content v-bind:class="{'dimmed':!item.checked}">
       <div>{{item.title}}</div>
       <div class="subtext">{{item.isHomeList && !item.checked ? i18n("Will be removed, as you have added this list yourself.") : item.origin}}</div>
      </v-list-tile-content>
     </template>
    </v-checkbox>
    <v-list-tile-action><v-icon class="home-row-handle">drag_handle</v-icon></v-list-tile-action>
   </v-list-tile>
   <v-subheader v-if="available.length>0" key="available">{{i18n("Available")}}</v-subheader>
   <v-list-tile v-for="(item, index) in available" :key="item.id" v-if="!item.hidden" class="settings-list-thin-item">
    <v-checkbox :input-value="false" @change="add(index)" style="display:flex" :id="'hrd-'+item.id">
     <template v-slot:label>
      <v-list-tile-avatar>
       <v-icon v-if="undefined!=item.icon">{{item.icon}}</v-icon>
       <img v-else-if="item.svg" class="svg-img" :src="item.svg | svgIcon(darkUi)"></img>
      </v-list-tile-avatar>
      <v-list-tile-content>
       <div>{{item.title}}</div>
       <div class="subtext">{{item.origin}}</div>
      </v-list-tile-content>
     </template>
    </v-checkbox>
   </v-list-tile>
   </transition-group>
  </v-list>
  <div class="dialog-padding"></div>
  <v-card-actions>
   <v-spacer></v-spacer>
   <v-btn flat @click="show=false">{{i18n('Close')}}</v-btn>
  </v-card-actions>
 </v-card>
</v-dialog>
`,
    data() {
        return {
            show: false,
            shown: [],
            available: [],
            dragged: undefined
        }
    },
    computed: {
        darkUi() {
            return this.$store.state.darkUi
        }
    },
    mounted() {
        bus.$on('homerows.open', function() {
            // Names of the apps that rows are from
            lmsCommand("", ["apps", 0, LMS_BATCH_SIZE]).then(({data}) => {
                let names = {};
                (data && data.result && data.result.appss_loop ? data.result.appss_loop : []).forEach(a => { names[a.cmd] = a.name; });
                this.open(names);
            }).catch(err => {
                this.open({});
            });
        }.bind(this));
        bus.$on('closeDialog', function(dlg) {
            if (dlg == 'homerows') {
                this.show=false;
            }
        }.bind(this));
    },
    methods: {
        open(appNames) {
            let ids = this.$store.state.detailedHomeItems;
            let rows = allHomeRows().map(row => Object.assign({}, row, {
                checked: ids.indexOf(row.id)>=0,
                origin: homeRowOrigin(row, appNames),
                hidden: DETAILED_HOME_STD_PREFIX+"favorites"==row.id && this.$store.state.sortFavorites
            }));
            this.shown = rows.filter(r => r.checked).sort((a, b) => ids.indexOf(a.id)-ids.indexOf(b.id));
            this.available = rows.filter(r => !r.checked);
            this.show = true;
        },
        add(index) {
            let item = this.available.splice(index, 1)[0];
            item.checked = true;
            this.shown.push(item);
        },
        save() {
            let ids = this.shown.filter(r => r.checked).map(r => r.id);
            if (!arraysEqual(ids, this.$store.state.detailedHomeItems)) {
                this.$store.commit('setDetailedHomeItems', ids);
                bus.$emit('browseDisplayChanged');
            }
        },
        i18n(str) {
            if (this.show) {
                return i18n(str);
            } else {
                return str;
            }
        },
        dragStart(item, ev) {
            ev.dataTransfer.effectAllowed = 'move';
            ev.dataTransfer.setData('text/plain', "dth:"+item.id);
            ev.dataTransfer.setDragImage(ev.currentTarget, 0, 0);
            this.dragHeight = ev.currentTarget.offsetHeight;
            // Delay, as otherwise the dragged image would be dimmed as well
            setTimeout(function() { this.dragged = item; }.bind(this), 0);
            window.mskDragActive = true;
        },
        dragEnd() {
            this.dragged = undefined;
            setTimeout(function() { window.mskDragActive = false; }, 250);
        },
        // Move the row while it is dragged, so that the list always shows how it would be after dropping
        dragOver(index, ev) {
            if (undefined==this.dragged) {
                return;
            }
            ev.preventDefault(); // Otherwise drop is never called!
            let from = this.shown.indexOf(this.dragged);
            let now = new Date().getTime();
            // Rows pass below the pointer while they move out of the way
            if (from==index || now<this.movingUntil) {
                return;
            }
            // Rows can be of different height. Move only if the dragged one would then be below the pointer, or else the
            // two would swap again and again.
            let rect = ev.currentTarget.getBoundingClientRect();
            if (from<index ? ev.clientY>=rect.bottom-this.dragHeight : ev.clientY<=rect.top+this.dragHeight) {
                this.shown = arrayMove(this.shown, from, index);
                this.movingUntil = now+HOME_ROW_MOVE_DURATION;
            }
        },
        drop(ev) {
            ev.preventDefault();
            this.dragEnd();
        }
    },
    watch: {
        'show': function(val) {
            this.$store.commit('dialogOpen', {name:'homerows', shown:val});
            if (!val) {
                this.save();
            }
        }
    }
})
