/* Klick-für-Klick-Hilfe für den Cloud-Sync-Assistenten. Keine Zugangsdaten. */
(function (root) {
  const TZ = root.TZ = root.TZ || {};

  function appLocation() {
    try {
      if (root.location && root.location.href) {
        const u = new URL(root.location.href);
        u.hash = '';
        u.search = '';
        if (u.pathname.endsWith('index.html')) u.pathname = u.pathname.slice(0, -'index.html'.length);
        if (!u.pathname.endsWith('/')) u.pathname += '/';
        return { pages: u.origin + u.pathname, origin: u.origin };
      }
    } catch (e) { /* Tests ohne Browser-Adresse */ }
    return { pages: 'http://localhost:8080/', origin: 'http://localhost:8080' };
  }
  const loc = appLocation();
  const PAGES = loc.pages;
  const ORIGIN = loc.origin;

  TZ.help = {
    pages: PAGES,
    origin: ORIGIN,
    profiles: {
      title: 'Erste Einrichtung & Profile',
      steps: [
        'Öffne die App. Du siehst den Willkommensbildschirm. Tippe auf „Los geht’s“.',
        'Trag einen Familiennamen ein, zum Beispiel „Unsere Familie“. Tippe auf „Weiter“.',
        'Elternprofil: Trag den Namen ein (zum Beispiel „Mama“ oder „Papa“) und eine PIN mit 4 bis 8 Ziffern. Wiederhole die PIN. Tippe auf „Elternprofil hinzufügen“.',
        'Für ein zweites Elternteil tippe noch einmal auf dasselbe Formular, trag den anderen Namen und eine andere PIN ein und füge es hinzu. Mindestens ein Elternprofil muss bleiben.',
        'Tippe auf „Weiter“.',
        'Kind: Trag den Namen ein. Die 4-stellige Kinder-PIN ist freiwillig. Leer lassen heißt: dieses Kind kann Aufgaben ohne PIN melden. Mit PIN kann ein Geschwisterkind nicht unter diesem Namen melden.',
        'Basis-Taschengeld ist freiwillig. Schalter „Basis-Taschengeld aktiv“, Betrag und Rhythmus „pro Woche“ oder „pro Monat“. Die App bucht denselben Zeitraum nur einmal.',
        'Tippe auf „Kind hinzufügen“. Wiederhole das für weitere Kinder. Dann „Weiter“.',
        'Aufgaben: Tippe auf einen Vorschlag oder trag selbst Name, Betrag und Typ ein (täglich, wöchentlich, bonus, pflicht). Optional ein Kind und ein Tageslimit. „Aufgabe hinzufügen“, dann „Fertig“.',
        'Die PIN wird nur als Prüfwert gespeichert, nie im Klartext und nie in einem Einrichtungslink.'
      ]
    },
    google: {
      title: 'Google Drive',
      scope: 'https://www.googleapis.com/auth/drive.file',
      steps: [
        'Öffne https://console.cloud.google.com/ und melde dich mit dem Google-Konto an, das die Familiendatei besitzen soll.',
        'Oben in der Leiste auf den Projektnamen klicken (oder „Projekt auswählen“).',
        'Im Fenster oben rechts „Neues Projekt“ klicken.',
        'Projektname: FamilyFlow. Speicherort so lassen. „Erstellen“ klicken und warten, bis das Projekt oben ausgewählt ist.',
        'Links das Menü (drei Striche) öffnen → „APIs und Dienste“ → „Bibliothek“.',
        'Oben suchen: Google Drive API. Den Treffer öffnen und „Aktivieren“ klicken.',
        'Menü → „APIs und Dienste“ → „OAuth-Zustimmungsbildschirm“. In neueren Konsolen heißt der Bereich „Google Auth platform“ → „Zielgruppe“ / Audience.',
        'Nutzertyp „Extern“ wählen (normale Gmail-Konten) und „Erstellen“ klicken. „Intern“ nur wählen, wenn du ein kostenpflichtiges Google-Workspace-Konto für eine Organisation hast.',
        'App-Name: FamilyFlow. E-Mail für den Nutzersupport: deine Gmail. Entwicklerkontakt: dieselbe Adresse. Speichern.',
        'Bei „Bereiche“ / Scopes „Bereich hinzufügen“ klicken. Den Umfang https://www.googleapis.com/auth/drive.file anhaken. Wenn er nicht in der Liste steht, „Umfang manuell hinzufügen“ und genau diese Adresse einfügen. Aktualisieren, dann Speichern.',
        'Diesen Umfang nicht durch die volle Drive-Berechtigung ersetzen. drive.file sieht nur Dateien, die diese App selbst anlegt.',
        'Unter „Testnutzer“ / Test users jede Gmail-Adresse der Familie hinzufügen, die sich verbinden soll. Speichern.',
        'Solange der Status „Testen“ ist, läuft die Anmeldung nur für Testnutzer und läuft nach 7 Tagen ab. Wenn alles klappt: auf der Übersichtsseite „App veröffentlichen“ / „In Produktion“ klicken. drive.file ist kein sensibler Umfang, eine Google-Prüfung ist dafür normalerweise nicht nötig.',
        'Menü → „APIs und Dienste“ → „Anmeldedaten“.',
        'Oben „+ Anmeldedaten erstellen“ → „OAuth-Client-ID“.',
        'Anwendungstyp: „Webanwendung“. Name: FamilyFlow Web.',
        'Unter „Autorisierte JavaScript-Quellen“ „URI hinzufügen“: ' + ORIGIN + ' . Für einen Test auf dem eigenen Rechner zusätzlich http://localhost:8080 . Kein Pfad, kein Schrägstrich am Ende der Quelle.',
        'Unter „Autorisierte Weiterleitungs-URIs“ „URI hinzufügen“: ' + PAGES + ' . Achte auf das https und den Schrägstrich am Ende. Für lokal zusätzlich http://localhost:8080/ .',
        '„Erstellen“ klicken. Die Client-ID kopieren. Sie endet auf .apps.googleusercontent.com .',
        'Das Client-Geheimnis ignorieren. Nicht in die App einfügen, nicht ins Git, nicht weitergeben. Für diese App brauchst du nur die Client-ID.',
        'In der FamilyFlow-App: Mehr → Cloud-Sync → Google Drive. Client-ID einfügen. „Mit Google verbinden“.',
        'Google-Konto wählen, das als Testnutzer eingetragen ist. Zugriff erlauben. Die Seite kehrt zur App zurück.',
        '„Neue Familiendatei anlegen“ tippen. Die App legt familyflow-daten.json neu in deinem Drive an. Eine alte Tabelle wird nicht angefasst.',
        'Die Datei-ID steht danach in der App. „In Google Drive öffnen“ → Teilen → die Familie als Bearbeiter eintragen.',
        'Weitere Geräte: „Gerät koppeln“ und den QR-Code oder Link öffnen. Dieselbe Client-ID und dieselbe Datei-ID. Am zuverlässigsten ist dasselbe Google-Konto auf allen Geräten, weil drive.file fremde Dateien oft nicht sieht, auch wenn sie geteilt sind.'
      ],
      trouble: [
        '„Zugriff blockiert“ oder „App nicht bestätigt“: Die Gmail fehlt unter Testnutzer, oder die App ist noch im Test und das Konto ist neu.',
        'Anmeldung kommt nicht zur App zurück: Die Weiterleitungs-URI weicht ab. Sie muss Zeichen für Zeichen der Adresse entsprechen, die die App unter „Diese Weiterleitungs-URI“ anzeigt, inklusive Schrägstrich.',
        'Nach einer Woche muss man sich neu anmelden: Status steht noch auf „Testen“. App veröffentlichen.',
        '„Datei nicht gefunden“ auf dem zweiten Konto: drive.file erlaubt das. Dieselbe Google-Anmeldung auf allen Geräten verwenden.',
        'redirect_uri_mismatch: In den Anmeldedaten fehlt genau diese URI, oder sie wurde als JavaScript-Quelle statt als Weiterleitungs-URI eingetragen.'
      ]
    },
    microsoft: {
      title: 'Microsoft OneDrive',
      scope: 'Files.ReadWrite',
      steps: [
        'Öffne https://entra.microsoft.com/ . Alternativ https://portal.azure.com/ und dort „Microsoft Entra ID“ suchen.',
        'Links „Anwendungen“ → „App-Registrierungen“ (App registrations). „Neue Registrierung“.',
        'Name: FamilyFlow.',
        'Unterstützte Kontotypen: „Konten in einem beliebigen Organisationsverzeichnis und persönliche Microsoft-Konten“ auswählen. Das ist der Eintrag mit „personal Microsoft accounts“.',
        'Bei „Umleitungs-URI“ die Plattform „Single-Page-Application (SPA)“ wählen, nicht „Web“.',
        'URI einfügen: ' + PAGES + ' . Registrieren.',
        'Auf der Übersichtsseite „Anwendungs-ID (Client)“ kopieren. Das ist eine UUID. Nicht die Objekt-ID und nicht die Verzeichnis-ID.',
        'Links „Authentifizierung“. Prüfen, dass die URI unter „Single-Page-Application“ steht. Steht sie unter „Web“, den Web-Eintrag löschen und denselben URI unter SPA neu hinzufügen. Speichern.',
        '„Implicit Grant“ / Zugriffstoken-Kontrollkästchen leer lassen. Die App benutzt PKCE, kein implizites Token.',
        'Links „API-Berechtigungen“ → „Berechtigung hinzufügen“ → „Microsoft Graph“ → „Delegierte Berechtigungen“.',
        'Suchen: Files.ReadWrite . Nur dieses Kästchen setzen. Nicht Files.ReadWrite.All . „Berechtigungen hinzufügen“.',
        '„Administratorzustimmung erteilen“ ist für persönliche Microsoft-Konten nicht nötig. Den grauen Knopf ignorieren.',
        '„Zertifikate & Geheimnisse“ nicht anfassen. Kein geheimes Clientschlüssel. Ein Geheimnis würde die Anmeldung im Browser eher kaputtmachen.',
        'In der App: Mehr → Cloud-Sync → OneDrive. Anwendungs-ID einfügen. „Mit Microsoft verbinden“.',
        'Mit dem Microsoft-Konto anmelden, das die Datei besitzen soll. Zugriff auf Dateien erlauben.',
        '„Neue Familiendatei anlegen“. Die App erzeugt den Ordner FamilyFlow und darin familyflow-daten.json .',
        'Optional „Freigabelink erzeugen“. Den Link nur an die Familie geben. Wer den Link hat, kann die Datei ändern.',
        'Auf dem nächsten Gerät den Kopplungslink öffnen (enthält Anbieter, Client-ID, Datei-ID oder Freigabelink, kein Kennwort und keine PIN) und dasselbe Microsoft-Konto oder ein Konto verbinden, das die Datei sehen darf.'
      ],
      trouble: [
        'Die Anmeldung bleibt bei „Token“ hängen oder die Konsole zeigt einen CORS-Fehler: Die Umleitungs-URI steht unter „Web“ statt unter „SPA“. Auf SPA umziehen.',
        '„AADSTS50011“: Die URI in Entra und die URI in der App (Schaltfläche kopieren) sind nicht gleich, oft fehlt der Schrägstrich am Ende.',
        'Persönliches Konto wird abgelehnt: Bei der Registrierung war nur „nur dieses Organisationsverzeichnis“ gewählt. Neue Registrierung mit persönlichen Konten.',
        'Need admin approval: Es wurde aus Versehen eine Berechtigung gewählt, die Zustimmung braucht. Nur Files.ReadWrite delegiert lassen und die andere Berechtigung entfernen.'
      ]
    },
    dropbox: {
      title: 'Dropbox',
      scope: 'files.content.read files.content.write',
      steps: [
        'Öffne https://www.dropbox.com/developers/apps und melde dich an.',
        '„Create app“ klicken.',
        'Choose an API: „Scoped access“ wählen.',
        'Choose the type of access: „Full Dropbox“, damit ein Pfad wie /familyflow-daten.json oder ein gemeinsamer Ordner funktioniert. „App folder“ nur, wenn die Datei ausschließlich unter Apps/Dein-App-Name liegen soll.',
        'Name: FamilyFlow. Der Name muss weltweit eindeutig sein. Wenn er vergeben ist, einen Zusatz anhängen, zum Beispiel FamilyFlow-Familie.',
        'Die Nutzungsbedingungen bestätigen und „Create app“ klicken.',
        'Oben den Reiter „Permissions“ öffnen. files.content.read und files.content.write ankreuzen. Unten „Submit“ klicken. Ohne Submit gelten die Häkchen nicht.',
        'Reiter „Settings“. Bei „OAuth 2“ unter „Redirect URIs“ die Adresse ' + PAGES + ' einfügen und „Add“ klicken.',
        'Dieselbe URI für einen lokalen Test zusätzlich als http://localhost:8080/ eintragen, wenn du sie brauchst.',
        'Oben „App key“ kopieren. „App secret“ ignorieren und nirgends einfügen.',
        'In der App: Mehr → Cloud-Sync → Dropbox. App-Key einfügen. Pfad so lassen oder einen Ordner davorsetzen, zum Beispiel /Familie/familyflow-daten.json .',
        '„Mit Dropbox verbinden“. Zugriff erlauben. Zurück in der App „Neue Familiendatei anlegen“.',
        'In Dropbox den Ordner mit der Familie teilen (Teilen → Können bearbeiten). Auf den anderen Geräten denselben Pfad eintragen, so wie der Ordner dort heißt, und denselben App-Key verwenden.'
      ],
      trouble: [
        'invalid_scope oder missing scope: Auf Permissions files.content.read und files.content.write setzen und Submit nicht vergessen. Danach die Verbindung in der App neu starten.',
        'Redirect-URI-Fehler: Die URI muss exakt ' + PAGES + ' sein, mit https und Schrägstrich am Ende.',
        'conflict oder Datei wurde zwischenzeitlich geändert: einfach noch einmal auf „Synchronisieren“ tippen. Die App führt die Stände zusammen und prüft die rev, statt blind zu überschreiben.',
        'Auf dem zweiten Konto „nicht gefunden“: Der Pfad heißt dort anders, oder der Ordner wurde noch nicht angenommen. In Dropbox den geteilten Ordner öffnen und den Pfad in der App anpassen.'
      ]
    },
    webdav: {
      title: 'WebDAV (Nextcloud, ownCloud, MagentaCLOUD, STRATO, NAS)',
      steps: [
        'Such die WebDAV-Adresse deines Anbieters. Sie muss auf die Datei zeigen, nicht nur auf den Ordner. Beispiel Nextcloud: https://cloud.example.de/remote.php/dav/files/BENUTZERNAME/FamilyFlow/familyflow-daten.json',
        'Nextcloud: Oben rechts auf das Profilbild → „Persönlich“ oder „Einstellungen“ → „Sicherheit“ → unten „App-Passwort“ / „Neues App-Passwort erstellen“. Name: FamilyFlow. Das angezeigte Passwort kopieren. Das normale Anmeldepasswort musst du dafür nicht in die App schreiben.',
        'Den Ordner FamilyFlow vorher in der Nextcloud anlegen (Dateien → Plus → Neuer Ordner). Die Datei selbst legt die App beim ersten Speichern an, wenn der Ordner existiert.',
        'MagentaCLOUD: In der Cloud-Hilfe die WebDAV-URL nachsehen (häufig eine Adresse mit /remote.php/webdav/ oder eine vom Anbieter genannte DAV-URL). Ein gerätespezifisches Passwort verwenden, falls Magenta eines anbietet. Hänge /FamilyFlow/familyflow-daten.json an die Basis-URL an.',
        'STRATO HiDrive: Im HiDrive-Login unter Einstellungen die WebDAV-Adresse kopieren (sie beginnt oft mit https:// und enthält webdav). Ordner FamilyFlow anlegen. Datei-URL: Basisadresse plus /FamilyFlow/familyflow-daten.json . Als Passwort das HiDrive-Passwort oder ein App-Passwort, nie ins Git.',
        'NAS (Synology, QNAP und ähnlich): Systemsteuerung → Dateidienste → WebDAV einschalten. HTTPS-Port merken, oft 5006. URL-Form: https://deine-adresse:5006/FamilyFlow/familyflow-daten.json . Ein eigenes Benutzerkonto nur für die Familie anlegen, nicht das Admin-Konto.',
        'In der App: Mehr → Cloud-Sync → WebDAV. Datei-URL, Benutzername und Passwort eintragen. „Verbindung prüfen“ tippt einen Abruf an. „Speichern und synchronisieren“ legt die Datei an, wenn der Ordner da ist.',
        'Das Passwort bleibt nur in diesem Browser (lokaler Speicher). Es steht nicht im QR-Code und nicht in der JSON-Datei.',
        'Andere Geräte: Kopplungslink enthält die Datei-URL, aber nicht das Passwort. Auf jedem Gerät Benutzername und Passwort einmal eintragen.',
        'CORS, sonst blockt der Browser den Zugriff: Der Server muss auf Anfragen der App antworten. Nötige Antwort-Header: Access-Control-Allow-Origin: ' + ORIGIN + ' (oder die genaue Herkunft, die die App anzeigt), Access-Control-Allow-Methods: GET, PUT, OPTIONS, Access-Control-Allow-Headers: Authorization, Content-Type, If-Match, Access-Control-Expose-Headers: ETag. OPTIONS muss ohne Anmeldung mit Status 204 durchgehen.',
        'Nextcloud: Das stellen viele Installationen nicht von allein an. In der Server-Konfiguration (config.php oder der Webserver davor) die Header setzen, oder ein kleines CORS-Plugin nutzen, das nur diese Herkunft erlaubt. Wenn du den Server nicht verwaltest, nimm Google Drive, OneDrive oder Dropbox.',
        'MagentaCLOUD, STRATO und viele NAS-Geräte senden diese Header nicht. Dann sagt die App „keine Verbindung“ oder die Browser-Konsole zeigt „CORS“. Daran kann die App nichts ändern. Dann den Anbieter wechseln oder bei Nextcloud die Header setzen.'
      ],
      trouble: [
        '401 oder 403: Benutzername oder App-Passwort falsch, oder der Benutzer darf den Ordner nicht beschreiben.',
        '404 beim Lesen ist am Anfang normal, solange die Datei noch fehlt. 404 oder 409 beim Speichern heißt oft: der Ordner FamilyFlow existiert noch nicht.',
        '412: Jemand hat gleichzeitig gespeichert. Nochmal auf „Synchronisieren“ tippen. Die App sendet If-Match mit dem ETag und führt sonst zusammen.',
        'Gemischter Inhalt: Die App läuft über https. Eine http-NAS im Internet wird der Browser blocken. HTTPS am NAS einschalten oder nur im eigenen WLAN mit einer Ausnahme arbeiten. Lieber https.',
        'Selbstsigniertes Zertifikat: Der Browser muss der NAS-Adresse einmal vertrauen (die Adresse direkt öffnen und die Warnung nur annehmen, wenn es wirklich deine NAS ist).'
      ]
    },
    devices: {
      title: 'Als App installieren und Geräte koppeln',
      steps: [
        'Android, Chrome: Die Seite öffnen. Unten oder im Menü mit den drei Punkten „App installieren“ oder „Zum Startbildschirm hinzufügen“ tippen. Bestätigen. Das Symbol „FamilyFlow“ startet ohne Browserleiste.',
        'iPhone oder iPad, Safari: Teilen-Symbol (Quadrat mit Pfeil) tippen → „Zum Home-Bildschirm“. Name lassen, „Hinzufügen“. Die Installation geht in Safari, nicht in Chrome auf dem iPhone.',
        'Am Computer: Im Chrome-Fenster rechts in der Adresszeile das Installieren-Symbol, oder Menü → „FamilyFlow installieren“.',
        'Koppeln: Auf dem eingerichteten Gerät Eltern-PIN öffnen → Mehr → Cloud-Sync. Unten „Gerät koppeln“. Den QR-Code auf dem neuen Gerät mit der Kamera öffnen oder „Link kopieren“.',
        'Der Link enthält Anbieter, Client-ID und Datei-ID oder Pfad. Er enthält keine PIN, kein WebDAV-Passwort und kein Zugriffstoken.',
        'Auf dem neuen Gerät den Link öffnen, denselben Anbieter verbinden und einmal anmelden. Liegt dort noch keine Familie, übernimmt die App die Datei aus der Cloud.',
        'Wenn auf beiden Geräten schon etwas eingetragen wurde, führt „Synchronisieren“ die Einträge über Zeitstempel zusammen. Nichts wird nur deshalb gelöscht, weil es auf einem Gerät fehlt. Löschungen tragen ein updatedAt und ein deleted-Kennzeichen und setzen sich durch, wenn sie neuer sind.'
      ]
    },
    privacy: {
      title: 'Datenschutz, Export und Backup',
      steps: [
        'Mehr → Datenschutz & DSGVO erklärt den Speicherort: dieses Gerät und, wenn du verbindest, deine eigene Datei bei Google, Microsoft, Dropbox oder auf deinem WebDAV.',
        '„JSON exportieren“ speichert die ganze Familiendatei. Darin sind Namen, Beträge und PIN-Prüfwerte, nicht die PIN im Klartext und nicht die Cloud-Anmeldung.',
        '„CSV exportieren“ speichert die Bewegungen für eine Tabellenkalkulation (Semikolon, Komma als Dezimalzeichen).',
        'Im Verlauf filterst du den Monat und kannst „CSV für diesen Monat“ oder „Drucken“ wählen.',
        'Elternbereich → „Alte Einträge bereinigen“: Datum wählen. „Texte anonymisieren“ lässt Beträge stehen und entfernt Beschreibungen. „Einträge löschen“ nimmt alte Zeilen aus dem Saldo. Beides erst nach einer Rückfrage.',
        '„Lokale Daten löschen“ leert nur dieses Gerät: Familie, Anmeldung, WebDAV-Passwort, Zwischenspeicher. Die Datei in der Cloud bleibt, bis du sie dort selbst löschst.',
        'Ein JSON kannst du unter Datenschutz mit „Backup wiederherstellen“ zurückholen. Das ersetzt den Stand auf diesem Gerät und wird beim nächsten Sync hochgeladen.',
        'Aufgaben aus einer CSV ergänzen: Spalten Aufgabe und Betrag, optional Typ und MaxProTag. Beispiel: Aufgabe;Betrag;Typ;MaxProTag und darunter Tisch decken;0,50;täglich;1 .',
        'Es gibt keine Analyse-Skripte, keine externen Schriftarten und keine Werbenetze. Google, Microsoft oder Dropbox werden erst angesprochen, wenn du auf Verbinden tippst.'
      ]
    }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
