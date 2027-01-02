[% PROCESS materialhelpheader.html %]
<h1>Wprowadzenie</h1>
<p>MaterialSkin to (mamy nadzieję) prosta aplikacja webowa HTML5 dla serwera Lyrion, oferująca 2 główne układy:
  <ul>
    <li>Mobilny</li>
    <li>Desktopowy</li>
  </ul>
Domyślnie aplikacja stara się dobrać właściwy układ w zależności od szerokości ekranu. Możesz jednak to nadpisać
w sekcji 'Ustawienia -> Interfejs' i wymusić konkretny układ.
</p>
<p>Ta strona pomocy zawiera podstawowe informacje, które ułatwią korzystanie z aplikacji.
</p>
<br/>

<h1>Układ mobilny</h1>
<p>Układ przeznaczony dla smartfonów i małych tabletów. Domyślnie zawiera u dołu standardowy pasek przełączania widoków,
  który pozwala zmieniać aktywny widok między:
  <ul>
    <li>Przeglądaj — umożliwia przeglądanie lokalnej biblioteki muzycznej, aplikacji, radia itp.</li>
    <li>Odtwarzanie — wyświetla informacje (np. tytuł, okładkę itp.) o aktualnie odtwarzanym utworze.</li>
    <li>Kolejka — wyświetla listę utworów znajdujących się w kolejce odtwarzania.</li>
  </ul>
Między widokami możesz przełączać się, dotykając odpowiedniego przycisku na dole ekranu lub przesuwając palcem w lewo/prawo.
Jeśli już znajdujesz się w danym widoku i ponownie dotkniesz jego przycisku, nastąpi:
  <ul>
    <li>Przeglądaj — powrót o jeden poziom wstecz (tak samo jak naciśnięcie przycisku Wstecz). Przytrzymanie przenosi na ekran 'Start'.</li>
    <li>Odtwarzanie — wyświetlenie informacji o wykonawcy, albumie i utworze, jeśli w systemie Lyrion zainstalowana jest wtyczka 'Music and Artist Information'. Przytrzymanie otwiera okno 'Uśpienie'.</li>
    <li>Kolejka — przewinięcie kolejki odtwarzania tak, aby bieżący utwór był widoczny.</li>
  </ul>
</p>
<br/>

<h1>Układ desktopowy</h1>
<p>Układ przeznaczony dla urządzeń z szerokim ekranem, takich jak laptopy i komputery stacjonarne. Wyświetla widok Przeglądaj
po lewej stronie, Kolejkę po prawej oraz szczegóły bieżącego utworu u dołu (jeśli w kolejce znajdują się utwory). Domyślnie
Kolejka nie jest 'przypięta', więc kliknięcie przycisku 'Przełącz kolejkę' na głównym pasku narzędzi wysunie ją z prawej strony.
Jeśli chcesz, aby Kolejka była zawsze widoczna po prawej, użyj przycisku menu w widoku Kolejki i wybierz 'Przypnij'.<br/><br/>
Kliknięcie przycisku 'Rozwiń 'Teraz odtwarzane'' na głównym pasku narzędzi zastąpi widoki Przeglądaj i Kolejka jednym widokiem
z dużą okładką i szczegółami utworu. Podobnie kliknięcie 'Pokaż informacje o bieżącym utworze' (jeśli zainstalowana jest wtyczka
'Music and Artist Information') otworzy widok z informacjami o wykonawcy, albumie i utworze (np. tekst utworu).
</p>
<br/>

<h1>Długie przytrzymanie</h1>
<p>Aplikacja obsługuje wiele skrótów dostępnych po długim przytrzymaniu elementu (przez pół sekundy lub dłużej).
Dostępne akcje długiego przytrzymania to:
  <ul>
    <li>Dolna zakładka 'Przeglądaj' w układzie mobilnym — jeśli widok Przeglądaj jest już otwarty, przytrzymanie przenosi na ekran 'Start'.</li>
    <li>Przycisk 'Wstecz' w widoku Przeglądaj — przejście na ekran 'Start'. Nie działa na iOS.</li>
    <li>Przycisk 'Wstecz' w nagłówkach okien dialogowych (np. 'Ustawienia odtwarzacza') — zamyka wszystkie okna dialogowe. Nie działa na iOS.</li>
    <li>Etykieta głośności — wyciszenie/wyłączenie wyciszenia.</li>
    <li>Przyciski 'Odtwórz/wstrzymaj' — zatrzymanie odtwarzania (działają jak przycisk 'Zatrzymaj').</li>
    <li>Ikona wyłączonego powtarzania lub ikona DSTM (nieskończoność) — otwiera opcje DSTM ('Nie przerywaj muzyki').</li>
    <li>Etykieta czasu trwania w kolejce — otwiera okno 'Przenieś kolejkę', jeśli masz 2 lub więcej odtwarzaczy.</li>
    <li>Ikona zasilania (w menu) — otwiera okno 'Uśpienie'.</li>
    <li>Ikona odtwarzacza (w menu) — otwiera okno 'Synchronizuj', jeśli masz 2 lub więcej odtwarzaczy.</li>
    <li>Pozycja 'Zarządzaj odtwarzaczami' w menu — otwiera okno 'Synchronizuj', jeśli masz 2 lub więcej odtwarzaczy.</li>
    <li>Przycisk 'Poprzedni utwór' — przewija o X sekund wstecz (przytrzymaj dłużej, aby przewinąć wielokrotnie). Czas skoku można skonfigurować.</li>
    <li>Przycisk 'Następny utwór' — przewija o X sekund do przodu (przytrzymaj dłużej, aby przewinąć wielokrotnie). Czas skoku można skonfigurować.</li>
    <li>Jeśli w 'Ustawieniach odtwarzacza' masz dodatkowe akcje ustawień z wtyczek, przytrzymanie jednej z nich doda ją do ekranu głównego ('Start').</li>
    <li>Dolny przycisk nawigacji 'Przeglądaj' na stronie 'Przeglądaj' — przejście na ekran 'Start'.</li>
    <li>Dolny przycisk nawigacji 'Odtwarzanie' na stronie 'Odtwarzanie' — otwiera okno 'Uśpienie'.</li>
    <li>Przycisk 'Wyczyść kolejkę' — czyści całą kolejkę bez pytania o potwierdzenie.</li>
    <li>Logo Lyrion w panelu bocznym — otwiera główną stronę WWW serwera Lyrion.</li>
  </ul>
</p>
<br/>

<h1>Zarządzaj odtwarzaczami</h1>
<p>Jeśli w systemie masz 2 lub więcej odtwarzaczy albo korzystasz z wielu instancji serwera Lyrion, w menu po kliknięciu
nazwy odtwarzacza na głównym pasku narzędzi pojawi się opcja 'Zarządzaj odtwarzaczami'. Otwiera ona okno prezentujące bieżący
stan wszystkich odtwarzaczy (aktualny utwór, głośność itp.). W tym oknie możesz:
  <ul>
    <li>Przeglądać standardowe odtwarzacze oraz odtwarzacze grupowe. 'Odtwarzacze grupowe' są widoczne tylko wtedy, gdy w Lyrion
    zainstalowana jest wtyczka 'Group Players'.</li>
    <li>Synchronizować odtwarzacze. Przeciągając jeden odtwarzacz na drugi, tworzysz grupę zsynchronizowanych odtwarzaczy. Aby usunąć
    odtwarzacz z grupy, przeciągnij go na główny pasek narzędzi (pojawi się tam komunikat 'Upuść tutaj, aby usunąć z grupy').</li>
    <li>Jeśli zainstalowana jest wtyczka 'Group Players', możesz w tym oknie tworzyć, edytować i usuwać grupy. W prawym górnym rogu
    okna znajduje się przycisk menu z akcją tworzenia odtwarzacza grupowego.</li>
    <li>Jeśli w sieci działa wiele instancji Lyrion, okno pozwala przenosić odtwarzacze z innej instancji Lyrion na bieżącą.</li>
    <li>Ustawić 'Domyślny' odtwarzacz. Odtwarzacz oznaczony jako domyślny zostanie wybrany automatycznie po ponownym uruchomieniu
    Material Skin. Jeśli przy starcie nie jest widoczny, zostanie użyty inny, ale gdy domyślny odtwarzacz znów się pojawi, zostanie
    automatycznie wybrany. Aby ustawić odtwarzacz jako 'Domyślny', kliknij przycisk menu (trzy kropki) po jego prawej stronie.</li>
  </ul>
Aktualnie aktywny odtwarzacz jest oznaczony półprzezroczystym podświetleniem. Odtwarzacz ustawiony jako 'Domyślny' ma obok nazwy
symbol ptaszka. Odtwarzacze z aktywnym wyłącznikiem czasowym (uśpieniem) mają obok nazwy ikonę łóżka.
</p>
<br/>

<h1>Ustawienia</h1>
<p>Ze względu na architekturę Lyrion dostępnych jest kilka okien ustawień.
  <ul>
    <li>Interfejs — zawiera ustawienia wyglądu i układu interfejsu Material Skin. Wszystkie zmiany są zapisywane lokalnie w bieżącej
    przeglądarce, więc dotyczą konkretnego użytkownika/urządzenia. Aby zapisać ustawienia domyślne, użyj przycisku menu w prawym górnym
    rogu okna — znajdziesz tam opcje 'Zapisz jako domyślne' oraz 'Przywróć domyślne'. Dodatkowe ustawienia Material Skin znajdują się
    również w kategorii Ustawienia serwera — te ustawienia są wspólne dla wszystkich użytkowników.</li>
    <li>Odtwarzacz — zawiera ustawienia konkretnego odtwarzacza, takie jak nazwa, budziki itp. Domyślnie wyświetlana jest tylko część
    opcji, ale Lyrion oferuje ich znacznie więcej. Aby uzyskać dostęp do wszystkich ustawień odtwarzacza w Lyrion, kliknij przycisk
    'Dodatkowe ustawienia' na dole okna. Jeśli odtwarzaczem jest piCorePlayer lub SqueezeESP32, okno zawiera także przycisk otwierający
    interfejs WWW konfiguracji tego urządzenia.</li>
    <li>Serwer — zawiera wszystkie ustawienia serwera Lyrion, m.in. instalację wtyczek itp.</li>
  </ul>
</p>
<br/>

<h1>Tryby przeglądania</h1>
<p>Standardowo w Lyrion lista trybów przeglądania (np. Wykonawcy, Albumy, Gatunki) jest konfigurowana osobno dla każdego odtwarzacza.
Dlatego w sekcji 'Dodatkowe ustawienia' w 'Ustawieniach odtwarzacza' znajduje się dział 'Additional Browse Modes'. Ponieważ jednak
ta aplikacja służy do sterowania wieloma odtwarzaczami, lista dostępnych w niej trybów przeglądania nie jest ustawiana tam, lecz
w 'Ustawienia -> Interfejs'. W tym oknie zobaczysz listę pól wyboru określających, które główne kategorie mają pojawiać się na ekranie
'Start'. Obok pozycji 'Moja muzyka' znajduje się ikona koła zębatego — kliknięcie jej otwiera okno konfiguracji trybów przeglądania
wyświetlanych w aplikacji.
</p>
<br/>

<h1>Biblioteki wirtualne</h1>
<p>Biblioteki wirtualne w Lyrion pozwalają tworzyć podbiblioteki z Twojej kolekcji muzycznej — na przykład osobną bibliotekę dla
każdego domownika, aby widział wyłącznie interesujących go wykonawców i albumy.
</p>
<p>Podobnie jak w przypadku trybów przeglądania, Lyrion standardowo ustawia aktywną bibliotekę osobno dla każdego odtwarzacza.
W tej aplikacji również możesz przypisać bibliotekę do odtwarzacza w oknie 'Ustawienia odtwarzacza' — ograniczy ona wówczas utwory
używane przez niektóre funkcje Lyrion (np. 'Losowy miks'). Aplikacja różni się jednak od standardowego Lyrion tym, że pozwala ustawić
wybór biblioteki dla samej tej instancji aplikacji, niezależnie od wybranego odtwarzacza. Dzięki temu domownik zawsze widzi swoją
bibliotekę bez względu na to, którym odtwarzaczem aktualnie steruje.
</p>
<p>Pamiętaj jednak, że biblioteki wirtualne i opcja ich wyboru nie będą widoczne, dopóki faktycznie nie utworzysz choć jednej takiej
biblioteki. Można to zrobić na kilka sposobów: zapisując wyniki opcji 'Wyszukiwanie zaawansowane' (kliknij ikonę lupy na ekranie
'Start' aplikacji, a następnie ikonę 'Wyszukiwanie zaawansowane') albo korzystając z wtyczek takich jak 'Simple library views'.
</p>
</div>
[% PROCESS materialhelpfooter.html %]
