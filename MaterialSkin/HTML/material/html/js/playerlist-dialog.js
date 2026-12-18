/**
 * LMS-Material
 *
 * Copyright (c) 2018-2026 Craig Drummond <craig.p.drummond@gmail.com>
 * MIT license.
 */
'use strict';

// Position within 'count' rows, each 'height' high, that y is at. 'top' is where the first one starts.
// Undefined if it is not at any.
function playerListDragPosition(top, height, count, y) {
    let pos = Math.floor((y - top) / height);
    return pos<0 || pos>=count ? undefined : pos;
}

Vue.component('lms-playerlist-dialog', {
    template: `
<v-dialog v-model="show" :width="550" persistent style="overflow:hidden" v-if="show">
 <v-card>
  <v-card-title>{{i18n("Player list")}}</v-card-title>
  <v-list-tile-sub-title style="padding-left:16px;padding-right:16px">{{i18n("Select favorite players, these will always be visible (if connected). Use drag'n'drop to change order.")}}</v-list-tile-sub-title>
  <v-list class="dialog-main-list" @drop.native="drop($event)">
   <transition-group name="player-row" tag="div" id="playerlist-dialog-list">
   <template v-for="(item, index) in players">
    <v-subheader key="standard" v-if="index==0 && players.length>1 && players[players.length-1].isgroup">
     {{i18n("Standard Players")}}
    </v-subheader>
    <v-subheader key="group" v-else-if="index>0 && item.isgroup && !players[index-1].isgroup">
     {{i18n("Group Players")}}
    </v-subheader>
    <v-list-tile :key="item.id" class="settings-list-thin-item" @dragstart.native="dragStart(index, $event)" @dragend.native="dragEnd()" draggable v-bind:class="{'player-row-dragged':dragged==item.id}">
     <v-checkbox v-model="item.enabled" style="display:flex" :id="'pld-'+item.id" :disabled="item.id==currentPlayer&&item.enabled">
      <template v-slot:label>
       <v-list-tile-avatar v-bind:class="{'dimmed':item.disconnected}">
        <v-icon v-if="undefined!=item.icon.icon">{{item.icon.icon}}</v-icon>
        <img v-else-if="item.icon.svg" class="svg-img" :src="item.icon.svg | svgIcon(darkUi)"></img>
       </v-list-tile-avatar>
       <v-list-tile-content v-bind:class="{'dimmed':item.disconnected}">
        <div v-if="item.disconnected">{{item.name}} ({{i18n("Disconnected")}})</div>
        <div v-else>{{item.name}}</div>
       </v-list-tile-content>
      </template>
     </v-checkbox>
    </v-list-tile>
   </template>
   </transition-group>
  </v-list>
  <v-divider></v-divider>
  <div style="height:8px"></div>
  <v-list-tile>
   <v-list-tile-content @click="alpha=!alpha" class="switch-label">
    <v-list-tile-title class="ellipsis">{{i18n('Sort alphabetically')}}</v-list-tile-title>
    <v-list-tile-sub-title class="ellipsis">{{i18n("Always sort players by name.")}}</v-list-tile-sub-title>
   </v-list-tile-content>
   <v-list-tile-action><m3-switch v-model="alpha"></m3-switch></v-list-tile-action>
  </v-list-tile>
  <div class="dialog-padding"></div>
  <v-card-actions>
   <v-spacer></v-spacer>
   <v-btn flat @click="close">{{i18n('Close')}}</v-btn>
  </v-card-actions>
 </v-card>
</v-dialog>
`,
    props: [],
    data() {
        return {
            show: false,
            players: [],
            alpha: true,
            dragged: undefined // ID of the player
        }
    },
    computed: {
        darkUi () {
            return this.$store.state.darkUi
        },
        currentPlayer () {
            return this.$store.state.player ? this.$store.state.player.id : undefined
        }
    },
    mounted() {
        bus.$on('playerlist.open', function() {
            let ids = new Set();
            this.players = [];
            for (let p=0, loop=this.$store.state.players, len=loop.length; p<len; ++p) {
                this.players.push(JSON.parse(JSON.stringify(loop[p])));
                ids.add(loop[p].id);
            }
            this.alpha=lmsOptions.playersAlphaSort;
            this.show=true;
            lmsCommand("", ["material-skin", "player-list"]).then(({data}) => {
                if (data.result && data.result.players_loop && this.show) {
                    for (let p=0, loop=data.result.players_loop, len=loop.length; p<len; ++p) {
                        if (1==loop[p].connected && ids.has(loop[p].id)) {
                            continue;
                        }
                        loop[p].playerid = loop[p].id; // For icon mapping
                        let weight = lmsOptions.playerWeightMap[loop[p].id];
                        this.players.push({
                            id:loop[p].id,
                            name:loop[p].name,
                            isgroup:'group'==loop[p].model,
                            disconnected:true,
                            icon:mapPlayerIcon(loop[p]),
                            weight:undefined==weight ? -1 : weight,
                            enabled:!lmsOptions.disabledPlayers.has(loop[p].id)
                        });
                    }
                    this.players.sort(playerSort);
                }
            }).catch(err => {
            });
        }.bind(this));
        bus.$on('closeDialog', function(dlg) {
            if (dlg == 'playerlist') {
                this.show=false;
            }
        }.bind(this));
    },
    methods: {
        close() {
            lmsOptions.playerWeightMap = {};
            let disabled = []
            let connectedPlayers = [];
            for (let p=0, loop=this.players, len=loop.length; p<len; ++p) {
                loop[p].weight = p;
                lmsOptions.playerWeightMap[loop[p].id] = p;
                if (!loop[p].enabled) {
                    disabled.push(loop[p].id);
                }
                if (!loop[p].disconnected) {
                    connectedPlayers.push(loop[p]);
                }
            }
            lmsOptions.playersAlphaSort=this.alpha;
            setLocalStorageVal('playersAlphaSort', lmsOptions.playersAlphaSort);
            if (!this.alpha) {
                setLocalStorageVal('playerWeightMap', JSON.stringify(lmsOptions.playerWeightMap));
            }
            setLocalStorageVal('disabledPlayers', disabled.join(','));
            lmsOptions.disabledPlayers = new Set(disabled);

            this.$store.commit('setPlayers', connectedPlayers.sort(playerSort));
            this.$store.commit('setPlayer', this.$store.state.player.id);
            this.players = [];
            this.show=false;
            bus.$emit('refreshServerStatus');
            bus.$emit('playerlistChanged');
        },
        i18n(str) {
            if (this.show) {
                return i18n(str);
            } else {
                return str;
            }
        },
        dragStart(which, ev) {
            if (undefined!=this.drag) { // Browsers don't always send 'dragend'
                this.dragEnd();
            }
            window.mskDragActive = true;
            ev.dataTransfer.effectAllowed = 'move';
            ev.dataTransfer.setData('text/plain', "dth:"+which);
            let row = ev.currentTarget;
            let list = document.getElementById("playerlist-dialog-list").parentNode;
            let er = row.getBoundingClientRect();
            let lr = list.getBoundingClientRect();
            if (er.y<lr.y || (er.y+er.height)>(lr.y+lr.height)) {
                row.scrollIntoView();
                er = row.getBoundingClientRect();
            }
            ev.dataTransfer.setDragImage(row, 0, 0);

            // Standard players and groups are listed one after the other, and each is sorted on its own
            let isSibling = p => p.isgroup==this.players[which].isgroup;
            let first = this.players.findIndex(isSibling);
            this.drag = {
                list: list,
                players: this.players, // Order before dragging
                first: first,
                count: this.players.filter(isSibling).length,
                from: which,
                to: undefined,
                height: er.height,
                top: er.top - lr.top + list.scrollTop - ((which-first)*er.height), // Of the first sibling, within the list
                dropped: false
            };
            document.addEventListener('dragenter', this.dragOver);
            document.addEventListener('dragover', this.dragOver);
            // Delay, as otherwise the drag image would be dimmed as well
            let id = this.players[which].id;
            setTimeout(function () {
                if (undefined!=this.drag) {
                    this.dragged = id;
                }
            }.bind(this), 0);
        },
        dragEnd() {
            if (undefined!=this.drag && !this.drag.dropped) {
                this.players = this.drag.players; // Cancelled, so move players back
            }
            document.removeEventListener('dragenter', this.dragOver);
            document.removeEventListener('dragover', this.dragOver);
            this.drag = undefined;
            this.dragged = undefined;
            setTimeout(function() { window.mskDragActive = false; }, 250);
        },
        // Players move out of the way while one is dragged, so that the list always shows how it would look after dropping
        dragOver(ev) {
            let drag = this.drag;
            let pos = drag.list.contains(ev.target)
                        ? playerListDragPosition(drag.list.getBoundingClientRect().top + drag.top - drag.list.scrollTop, drag.height, drag.count, ev.clientY)
                        : undefined;
            if (undefined!=pos) {
                ev.preventDefault(); // Otherwise drop is never called!
            }
            let to = undefined==pos ? undefined : drag.first + pos;
            if (to!=drag.to) {
                drag.to = to;
                this.players = undefined==to ? drag.players : arrayMove([...drag.players], drag.from, to);
            }
        },
        drop(ev) {
            if (undefined==this.drag || undefined==this.drag.to) {
                return;
            }
            ev.preventDefault();
            this.drag.dropped = true; // Players are where they should be already
            if (this.drag.to!=this.drag.from) {
                // Otherwise the new order would be lost. Set the weights first, as these are used once "alpha" changes.
                this.players.forEach((p, i) => { p.weight = i; });
                this.alpha = false;
            }
            this.dragEnd();
        }
    },
    watch: {
        'show': function(val) {
            this.$store.commit('dialogOpen', {name:'playerlist', shown:val});
        },
        'alpha': function(val) {
            lmsOptions.playersAlphaSort = this.alpha;
            this.players.sort(playerSort);
        }
    }
})
