# Cloud-Sync-Anleitung

Diese Anleitung ist für Menschen geschrieben, die so etwas zum ersten Mal einrichten. Du brauchst kein Programmierwissen. Jeder Schritt sagt, **wohin du klickst**, **was du einfügst** und **was du liegen lässt**.

Die App ist eine normale Webseite. Sie speichert zuerst nur auf dem Gerät. Eine Cloud brauchst du nur, wenn mehrere Handys denselben Stand sehen sollen. Dafür legt die App eine **neue Datei** namens `familyflow-daten.json` an. Eine alte Tabelle, ein altes Sheet und ein altes Skript bleiben, wo sie sind. Die App öffnet sie nicht.

Dieselbe Hilfe steht in der App: **Mehr → Cloud-Sync**, jeweils aufgeklappt unter **Klick für Klick**.

Die Adresse der App ist die veröffentlichte FamilyFlow-Adresse. Öffne sie im Browser.

Die Weiterleitungs-URI, die du bei Google, Microsoft und Dropbox einträgst, ist genau der Wert im Kasten **Weiterleitungs-URI** unter **Mehr → Cloud-Sync**.

Achte auf `https`, auf den Ordnernamen und auf den **Schrägstrich am Ende**. Wenn du die App lokal mit `python3 -m http.server 8080` startest, ist die URI `http://localhost:8080/`. Die App zeigt unter **Mehr → Cloud-Sync** die Adresse **dieses** Geräts in einem Kasten. Wenn die beiden Texte nicht gleich sind, nimm den aus der App.

---

## 1. Erste Einrichtung und Profile

Die Cloud kannst du später anschließen. Zuerst die Familie.

1. Seite öffnen. Du siehst **FamilyFlow** und darunter „Familien-Taschengeld & Aufgaben“.
2. **Los geht's** tippen. **Demo ansehen** ist nur eine Spielwiese mit „Kind 1“, „Kind 2“ und „Elternteil“. Die Demo hat keine PIN und geht in keine Cloud.
3. Familiennamen eintippen. Das ist die Überschrift in der App, zum Beispiel `Unsere Familie`. **Weiter**.
4. Erstes Elternprofil:
   - **Name:** wie das Kind euch nennt, zum Beispiel `Mama`.
   - **PIN:** 4 bis 8 Ziffern, die ihr euch merkt. Nicht das Jahr aus dem Kalender an die Pinnwand schreiben und hier wiederverwenden, wenn andere das sehen.
   - **PIN wiederholen:** dieselbe Ziffernfolge.
   - **Elternprofil hinzufügen**.
5. Der Name erscheint in der Liste darüber, mit dem Hinweis „PIN gesetzt“. Die PIN selbst siehst du danach nicht mehr.
6. Zweites Elternteil: das Formular noch einmal, anderer Name, andere PIN, wieder **Elternprofil hinzufügen**.
7. **Weiter**. Ohne mindestens ein Elternprofil bleibt der Knopf stehen und sagt Bescheid.
8. Erstes Kind:
   - **Name** eintragen.
   - **Kinder-PIN:** vier Ziffern **oder leer**. Leer heißt: dieses Kind tippt auf eine Aufgabe und meldet sie direkt. Mit PIN muss es die vier Ziffern eingeben. Dann kann das Geschwisterkind nicht unter diesem Namen melden.
   - **Kind hinzufügen**.
9. Optional den Bereich **Basis-Taschengeld** aufklappen.
   - Betrag, zum Beispiel `2,00` oder `2.00`.
   - Rhythmus **pro Woche** oder **pro Monat**.
   - **Aktiv: Ja**.
   - Die App bucht das Geld von selbst, sobald die Woche oder der Monat anbricht und jemand die App öffnet. Derselbe Zeitraum bekommt denselben Vermerk `BASIS|…`. Ein zweites Handy bucht nicht noch einmal.
10. Weiteres Kind genauso. **Weiter**.
11. Aufgaben: einen Vorschlag antippen (Häkchen heißt: ist dabei) oder selbst ausfüllen.
    - **Typ täglich:** darf jeden Tag gemeldet werden. Mit Tageslimit `1` nur einmal am Tag.
    - **Typ wöchentlich:** höchstens einmal in der Kalenderwoche (Montag bis Sonntag, Europe/Berlin).
    - **Typ pflicht:** steht in der Tagesliste ganz oben.
    - **Typ bonus:** Extra, ohne Wochengrenze.
    - Tageslimit leer = keine Tagesgrenze (eine Meldung kann trotzdem höchstens 20 Stück auf einmal sein).
12. **Fertig**.

Ab jetzt ist **Heute** die Startseite. Eine Aufgabe antippen, **Melden**. Sie steht auf „Wartet“, bis unter **Mehr → Eltern** jemand mit der passenden PIN auf **Gutschreiben** tippt. **Rückgängig** nimmt eine Freigabe zurück, inklusive eines Challenge-Bonus, wenn keine andere bestätigte Meldung derselben Aufgabe an dem Tag übrig ist.

**Mehr → Eltern** ist auch der Ort für:

- direkt buchen (eine negative Zahl ist ein Abzug),
- **Einkauf** oder **Auszahlung** (beides senkt das Guthaben, im Kontoauszug steht der Unterschied),
- Aufgaben ändern, archivieren, löschen,
- Basis-Taschengeld und Kinder-PIN nachträglich,
- ein weiteres Elternprofil und **Meine PIN ändern**,
- den Wettbewerb (voreingestellt **Aus**) und den Challenge-Prozentsatz,
- alte Einträge anonymisieren oder löschen.

---

## 2. Google Drive, Klick für Klick

Ziel: ein OAuth-Client vom Typ **Webanwendung**, Umfang nur `https://www.googleapis.com/auth/drive.file`, danach eine neue Datei in **deinem** Drive.

### Projekt und Drive-API

1. Öffne [https://console.cloud.google.com/](https://console.cloud.google.com/).
2. Melde dich mit dem Google-Konto an, das die Familiendatei **besitzen** soll. Am einfachsten nutzen danach alle Geräte dieses Konto.
3. Oben in der blauen Leiste auf den Projektnamen klicken. Steht dort „Projekt auswählen“, das ebenfalls anklicken.
4. Im Fenster oben rechts **Neues Projekt**.
5. Projektname: `FamilyFlow`. Organisation und Speicherort so lassen, wie sie sind, wenn du kein Firmenkonto hast.
6. **Erstellen**. Ein paar Sekunden warten. Oben muss jetzt dieses Projekt stehen. Wenn nicht: noch einmal auf den Namen klicken und `FamilyFlow` wählen.
7. Links das Menü mit den drei waagerechten Strichen öffnen.
8. **APIs und Dienste** → **Bibliothek**.
9. Oben ins Suchfeld `Google Drive API` tippen.
10. Den Treffer **Google Drive API** anklicken, nicht „Google Drive Activity API“ und nicht „Google Docs API“.
11. **Aktivieren**. Wenn der Knopf schon **Verwalten** heißt, ist sie an. Nichts weiter löschen.

### Zustimmungsbildschirm

1. Menü → **APIs und Dienste** → **OAuth-Zustimmungsbildschirm**.
2. Google hat die Seite umbenannt. Du kannst **Google Auth platform** und darin **Zielgruppe** oder **Branding** sehen. Der Inhalt ist derselbe.
3. Wenn du wählen musst: **Extern**. Das ist richtig für normale `@gmail.com`-Adressen. **Intern** nur wählen, wenn du ein kostenpflichtiges Google-Workspace für eine Firma oder Schule hast und alle Konten darin liegen.
4. **Erstellen** bzw. **Weiter**.
5. App-Name: `FamilyFlow`.
6. E-Mail für den Nutzersupport: deine eigene Gmail.
7. Unten die Entwickler-Kontaktadresse: dieselbe Gmail.
8. Speichern und, wenn es die Knöpfe gibt, durch die weiteren Seiten klicken, bis du bei Bereichen und Testnutzern bist. Logo und Startseite darfst du leer lassen.
9. **Bereiche** / **Scopes** / **Datenzugriff**: **Bereich hinzufügen oder entfernen**.
10. In der Liste `drive.file` suchen oder den Filter benutzen. Anhaken: `https://www.googleapis.com/auth/drive.file` (oft beschrieben als „Nur Dateien öffnen, die mit dieser App erstellt wurden“).
11. Steht der Umfang nicht dabei: **Umfang manuell hinzufügen** und genau diese Adresse einfügen:

    `https://www.googleapis.com/auth/drive.file`

12. **Aktualisieren**, dann **Speichern**.
13. Nicht anhaken: „Alle Dateien in Google Drive sehen, bearbeiten, erstellen und löschen“. Das ist mehr, als die App braucht, und Google prüft solche Apps strenger.
14. **Testnutzer** / **Test users** / **Zielgruppe**: **Add users** bzw. **Nutzer hinzufügen**. Jede Gmail eintragen, die auf **Mit Google verbinden** tippen soll, auch deine eigene. Speichern.
15. Auf der Übersicht steht der Status oft auf **Testen** / **Testing**. In diesem Zustand:
    - nur die Testnutzer kommen durch,
    - die Anmeldung kann nach **7 Tagen** ablaufen, dann einfach neu verbinden,
    - für den Dauerbetrieb danach **App veröffentlichen** / **In Produktion setzen** klicken.
16. `drive.file` gilt bei Google nicht als sensibler Umfang. Eine monatelange Prüfung ist dafür normalerweise **nicht** nötig. Wenn Google trotzdem einen Hinweis zeigt, lies ihn. Solange nur dieser eine Umfang drin ist, reicht Veröffentlichen für eine Familie.

### Client-ID anlegen

1. Menü → **APIs und Dienste** → **Anmeldedaten**.
2. Oben **+ Anmeldedaten erstellen** → **OAuth-Client-ID**. Wenn Google vorher nach einem Projekt oder dem Zustimmungsbildschirm fragt, die Schritte oben nachholen.
3. Anwendungstyp: **Webanwendung**. Nicht „Desktop“, nicht „Android“, nicht „Chrome-Erweiterung“.
4. Name: `FamilyFlow Web`. Der Name ist nur für dich in der Konsole.
5. **Autorisierte JavaScript-Quellen** → **URI hinzufügen**:

    die Herkunft aus dem Kasten in der App, ohne Pfad.

    Kein Seitenpfad dahinter, kein Schrägstrich am Ende. Das ist die Herkunft, nicht die Seite.

6. Für einen Test auf dem eigenen Rechner eine zweite Quelle:

    `http://localhost:8080`

7. **Autorisierte Weiterleitungs-URIs** → **URI hinzufügen**:

    die Weiterleitungs-URI aus der App, mit `https` und Schrägstrich am Ende.

    Zweite Zeile nur für lokal:

    `http://localhost:8080/`

8. Hier **mit** Schrägstrich am Ende. `http` und `https` sind verschiedene Einträge. `www` wäre ein dritter und wird nicht gebraucht.
9. **Erstellen**.
10. Ein Fenster zeigt die **Client-ID** und oft ein **Client-Geheimnis**. Kopiere nur die Client-ID. Sie endet auf `.apps.googleusercontent.com`.
11. Das Geheimnis **nicht** kopieren, **nicht** in die FamilyFlow-App einfügen, **nicht** in eine Chat-Nachricht und **nicht** in Git. Für diese App ist es überflüssig. Du kannst das Fenster mit **OK** schließen. Die ID findest du später in der Liste der Anmeldedaten wieder, wenn du auf den Namen `FamilyFlow Web` klickst.

### In der App verbinden

1. FamilyFlow-App öffnen, Familie muss schon angelegt sein (Abschnitt 1).
2. **Mehr** (unten rechts) → **Cloud-Sync**.
3. Den Kasten **Weiterleitungs-URI** mit dem Eintrag bei Google vergleichen. Ein fehlendes Zeichen reicht für die Meldung `redirect_uri_mismatch`.
4. **Google Drive** antippen.
5. **Google Client-ID** einfügen. Leerzeichen am Anfang und Ende weglassen.
6. **Mit Google verbinden**.
7. Das Google-Konto wählen, das unter den Testnutzern steht. Wenn eine Warnung „App nicht bestätigt“ kommt: **Erweitert** oder **Erweitert** / **Trotzdem weiter** (nur bei deiner eigenen Test-App, die du gerade selbst angelegt hast). Danach **Zulassen** / **Weiter** für den Dateizugriff.
8. Du landest wieder in der App. Die Adresszeile sollte keine lange `code=`-Zeichenkette mehr zeigen. Tut sie das doch, einmal neu laden. Klappt der Tausch nicht, siehe unten.
9. **Neue Familiendatei anlegen**. Die App ruft bei Google „Datei erstellen“ auf und schreibt danach den Inhalt. Der Name ist `familyflow-daten.json`.
10. Die Datei-ID erscheint im Feld **Datei-ID**. Stehen lassen.
11. Den Link **In Google Drive öffnen und teilen** öffnen.
12. Oben rechts **Teilen**.
13. Die Gmail-Adressen der Familie eintragen, Rolle **Bearbeiter**, nicht nur Betrachter. Senden.

### Zweites Gerät

1. Auf dem ersten Gerät unten im Cloud-Bereich **Gerät koppeln**. QR-Code oder **Link kopieren**.
2. Auf dem zweiten Gerät den Link öffnen. Er enthält die Client-ID und die Datei-ID. Er enthält nicht die PIN und nicht das Google-Passwort.
3. **Verbinden** und dasselbe Google-Konto benutzen, das die Datei angelegt hat.

Warum dasselbe Konto: der Umfang `drive.file` erlaubt der App nur Dateien, die **sie selbst für dieses Konto** erzeugt hat. Ein anderes Gmail-Konto sieht die Datei in der Drive-Oberfläche, wenn du sie geteilt hast, die App bekommt aber oft „Datei nicht gefunden“. Das ist die datensparsame Grenze, die wir absichtlich nicht aufweichen. Für getrennte Konten sind OneDrive, Dropbox oder WebDAV meist einfacher.

### Wenn Google hakt

| Was du siehst | Was du prüfst |
| --- | --- |
| `redirect_uri_mismatch` | Weiterleitungs-URI in der Konsole und Kasten in der App sind nicht gleich. Schrägstrich, `https`, kein `www`. |
| Zugriff blockiert / App nicht bestätigt, und „Weiter“ fehlt | Die Gmail ist nicht unter Testnutzer. Eintragen, ein paar Minuten warten, erneut verbinden. |
| Nach einer Woche muss man sich neu anmelden | Status steht noch auf **Testen**. App veröffentlichen, oder einfach neu auf **Mit Google verbinden** tippen. |
| Datei nicht gefunden auf dem zweiten Handy | Zweites Konto. Dasselbe Google-Konto verwenden oder einen anderen Anbieter. |
| `invalid_client` | Die Client-ID ist abgeschnitten oder es wurde das Geheimnis statt der ID eingefügt. |
| Die Datei ist leer oder sehr alt | Einmal **Synchronisieren** (der runde Pfeil oben). Die App liest zuerst und schreibt nur die zusammengeführte Fassung. |

---

## 3. Microsoft OneDrive, Klick für Klick

Ziel: eine App-Registrierung für **persönliche Microsoft-Konten**, Plattform **SPA**, Berechtigung nur **Files.ReadWrite**.

1. Öffne [https://entra.microsoft.com/](https://entra.microsoft.com/). Wenn du dort nicht landest: [https://portal.azure.com/](https://portal.azure.com/) öffnen, oben suchen nach `App-Registrierungen`.
2. Anmelden. Ein kostenloses Microsoft-Konto reicht. Du musst kein Azure-Abo mit Kreditkarte abschließen. Wenn Azure nach einem Abonnement fragt, bist du in einem anderen Menü (zum Beispiel „Ressource erstellen“). Zurück zur App-Registrierung, das ist kostenlos.
3. Links **Anwendungen** → **App-Registrierungen**. Englische Beschriftung: **App registrations**.
4. **Neue Registrierung** / **New registration**.
5. Name: `FamilyFlow`.
6. Bei „Unterstützte Kontotypen“ den **dritten** Eintrag wählen, sinngemäß: Konten in einem beliebigen Organisationsverzeichnis **und persönliche Microsoft-Konten** (Skype, Xbox, Outlook.com, Hotmail). Nicht den ersten Eintrag „nur dieses Organisationsverzeichnis“. Sonst kann sich ein privates Outlook-Konto nicht anmelden.
7. Unter „Umleitungs-URI“ die Plattform **Single-Page-Application (SPA)** aus der Liste wählen. Nicht **Web**.
8. In das Feld daneben:

    die Weiterleitungs-URI aus der App, mit `https` und Schrägstrich am Ende.

    Lokal zusätzlich später unter Authentifizierung `http://localhost:8080/` als zweite SPA-URI.

9. **Registrieren**.
10. Du bist auf der Übersicht. Kopiere **Anwendungs-ID (Client)** / **Application (client) ID**. Das ist eine UUID mit Bindestrichen, zum Beispiel in der Form `aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee`. Nicht die **Verzeichnis-ID (Mandant)** und nicht die **Objekt-ID**.
11. Links **Authentifizierung** / **Authentication** öffnen.
12. Prüfen: unter der Überschrift **Single-Page-Application** steht deine URI. Steht sie unter **Web**, das Web-Kreuz bzw. den Papierkorb der Web-Plattform benutzen und die URI neu unter SPA mit **URI hinzufügen** eintragen. **Speichern** nicht vergessen. Ohne SPA blockt der Browser den Token-Tausch (CORS).
13. Weiter unten **Implizite Genehmigung** / **Implicit grant**: die Kästchen für Zugriffs- und ID-Token **nicht** setzen. Die App schickt einen Code und einen PKCE-Prüfwert, kein Token in der Adresszeile.
14. „Öffentliche Clientflows zulassen“ darfst du auf **Ja** stellen. Für die SPA ist der entscheidende Punkt die Plattform SPA, nicht dieses Kästchen. Speichern.
15. Links **API-Berechtigungen** / **API permissions**.
16. **Berechtigung hinzufügen** → **Microsoft Graph** → **Delegierte Berechtigungen** (nicht Anwendungsberechtigungen).
17. Ins Suchfeld `Files.ReadWrite` tippen. Das Kästchen **Files.ReadWrite** setzen. Die Zeile meint Dateien, auf die der angemeldete Mensch Zugriff hat.
18. **Nicht** `Files.ReadWrite.All` und nicht `Sites.ReadWrite.All`.
19. **Berechtigungen hinzufügen**.
20. In der Liste sollten `Files.ReadWrite` und meist automatisch `User.Read` stehen. `User.Read` darfst du liegen lassen.
21. Den Knopf **Administratorzustimmung für … erteilen** bei einem rein privaten Konto **ignorieren**, wenn er grau ist oder eine Firmenanmeldung will. Persönliche Konten stimmen beim ersten **Mit Microsoft verbinden** selbst zu.
22. Links **Zertifikate und Geheimnisse** öffnen und **nichts** erstellen. Ein geheimer Clientschlüssel gehört zu Servern. In dieser App hat er nichts zu suchen. Liegt schon einer da, nicht kopieren.

### In der App

1. **Mehr → Cloud-Sync → OneDrive**.
2. Die Anwendungs-ID ins Feld **Anwendungs-ID (Client)** einfügen.
3. Den Pfad so lassen: `/FamilyFlow/familyflow-daten.json`. Die App legt den Ordner `FamilyFlow` an, wenn er fehlt.
4. **Mit Microsoft verbinden**. Konto wählen, „Dateien lesen und schreiben“ akzeptieren.
5. Zurück in der App: **Neue Familiendatei anlegen**.
6. Optional **Freigabelink erzeugen**. OneDrive liefert einen Bearbeiten-Link. Wer den Link kennt, kann die Datei ändern. Nur an die Familie schicken, nicht in eine öffentliche Gruppe.
7. Auf dem nächsten Gerät den Kopplungslink öffnen. Er kann die Datei-ID und den Freigabelink enthalten. Das Kind oder der andere Elternteil meldet sich mit dem eigenen Microsoft-Konto an, **wenn** die Datei mit diesem Konto geteilt ist oder der Freigabelink im Feld **Freigabelink** steht.

### Wenn Microsoft hakt

| Was du siehst | Was du prüfst |
| --- | --- |
| Die Seite bleibt weiß oder die Konsole sagt CORS beim Token | Die URI steht unter **Web** statt unter **SPA**. Umsortieren, erneut verbinden. |
| `AADSTS50011` | Die URI weicht ab. Schrägstrich, `https`, kein Leerzeichen. Den Text aus der App nehmen. |
| Privates Konto wird abgelehnt (`AADSTS50020` oder „nicht in diesem Mandanten“) | Bei der Registrierung war nur das eigene Organisationsverzeichnis gewählt. Neue Registrierung mit persönlichen Konten. Die alte kannst du liegen lassen. |
| „Approval required“ / Administrator muss zustimmen | Es ist eine Berechtigung zu viel ausgewählt. Unter API-Berechtigungen alles außer `Files.ReadWrite` (und dem harmlosen `User.Read`) entfernen. |
| Ordner fehlt, Speichern klappt nicht | Nochmal **Neue Familiendatei anlegen**. Die App schickt zuerst den Ordner, dann die Datei. |

---

## 4. Dropbox, Klick für Klick

Ziel: eine **Scoped App**, Rechte nur `files.content.read` und `files.content.write`, ohne App-Secret in der FamilyFlow-App.

1. Öffne [https://www.dropbox.com/developers/apps](https://www.dropbox.com/developers/apps) und melde dich an.
2. **Create app**.
3. Erste Frage, **Choose an API:** **Scoped access** wählen. Nicht die alte Variante ohne Bereiche, falls sie noch angeboten wird.
4. Zweite Frage, **Choose the type of access:** **Full Dropbox**. Damit darf die Datei unter `/familyflow-daten.json` oder in einem Ordner liegen, den du mit der Familie teilst. **App folder** sperrt die App in `Apps/Name-der-App` ein. Das geht auch, dann muss der Pfad in der FamilyFlow-App zu diesem Ordner passen, und das Teilen läuft über genau diesen Ordner. Für eine gemeinsam genutzte Familienablage ist **Full Dropbox** der direkte Weg.
5. Name der App: `FamilyFlow`. Dropbox verlangt einen weltweit eindeutigen Namen. Ist er weg, `FamilyFlow-Familie` oder ähnlich, ohne Sonderzeichen.
6. Die Bedingungen bestätigen, **Create app**.
7. Oben den Reiter **Permissions** öffnen.
8. Unter **Files and folders** zwei Kästchen setzen: `files.content.read` und `files.content.write`.
9. Ganz nach unten scrollen und **Submit** klicken. Ohne Submit sieht die Anmeldung die Rechte nicht, auch wenn die Häkchen noch da zu sein scheinen.
10. Reiter **Settings**.
11. Bei **OAuth 2** den Abschnitt **Redirect URIs** finden. Die URI einfügen:

    die Weiterleitungs-URI aus der App, mit `https` und Schrägstrich am Ende.

    **Add** klicken. Die URI muss danach in der Liste stehen, nicht nur im Eingabefeld.

12. Lokal, wenn nötig, zusätzlich `http://localhost:8080/` hinzufügen und wieder **Add**.
13. Oben auf der Settings-Seite **App key** kopieren. Das ist eine kürzere Zeichenkette, kein Geheimnis im engeren Sinn (sie steht später auch im Kopplungslink, weil der Browser sie braucht).
14. **App secret** nicht kopieren und nicht in die FamilyFlow-App einfügen. PKCE kommt ohne Secret aus. Ein Secret im Browser wäre für jeden lesbar, der die Seite öffnet.

### In der App

1. **Mehr → Cloud-Sync → Dropbox**.
2. **Dropbox App-Key** einfügen.
3. **Pfad:** `/familyflow-daten.json` lassen oder einen Ordner davorsetzen, den es in Dropbox schon gibt oder den Dropbox mit der Datei anlegen kann, zum Beispiel `/Familie/familyflow-daten.json`.
4. **Mit Dropbox verbinden**. Dropbox fragt, ob die App Dateien lesen und schreiben darf. **Zulassen**.
5. **Neue Familiendatei anlegen**.
6. Auf dropbox.com den Ordner öffnen, **Teilen**, die Familie einladen mit **Kann bearbeiten**.
7. Auf dem anderen Konto den geteilten Ordner annehmen. Der Pfad kann dort anders heißen. Diesen Pfad in der App auf diesem Gerät ins Feld **Pfad** schreiben, denselben App-Key verwenden, **Synchronisieren**.

Die App überschreibt nicht blind. Ohne bekannte Fassung benutzt sie „neu anlegen“ (`add`). Mit bekannter `rev` schreibt sie nur, wenn sich die Datei inzwischen nicht geändert hat (`update`). Bei einem Zusammenstoß liest sie neu und führt die Einträge über die Zeitstempel zusammen. Nochmal auf den runden Pfeil tippen, wenn eine Meldung über eine zwischenzeitliche Änderung kommt.

### Wenn Dropbox hakt

| Was du siehst | Was du prüfst |
| --- | --- |
| `invalid_scope` oder fehlende Berechtigung | Permissions: beide Häkchen und wirklich **Submit**. Danach in der App neu verbinden, damit ein neues Token die Rechte enthält. |
| Redirect-URI wird abgelehnt | URI in der Liste, nicht nur im Feld, mit Schrägstrich, `https`. |
| Datei auf dem zweiten Konto nicht gefunden | Ordner noch nicht angenommen, oder der Pfad heißt dort anders. Pfad anpassen. |
| Konflikt-Meldung | Einmal **Synchronisieren**. Nichts von Hand in der JSON-Datei umschreiben. |

---

## 5. WebDAV: Nextcloud, ownCloud, MagentaCLOUD, STRATO, NAS

WebDAV ist der Weg, wenn die Datei auf **eurem** Server oder eurer Festplatte im Netzwerk liegen soll. Der Browser spricht den Server direkt an. Deshalb muss der Server CORS erlauben. Viele große Anbieter tun das nicht. Lies den Abschnitt CORS, bevor du eine Stunde lang Passwörter ausprobierst.

Die Adresse muss die **Datei** sein. Ein Beispiel für Nextcloud:

`https://cloud.example.de/remote.php/dav/files/BENUTZERNAME/FamilyFlow/familyflow-daten.json`

`BENUTZERNAME` ist der Anmeldename, nicht der Anzeigename. Groß- und Kleinschreibung zählt oft.

### Nextcloud oder ownCloud

1. Im Browser bei deiner Nextcloud anmelden.
2. **Dateien** → Plus-Knopf → **Neuer Ordner** → Name `FamilyFlow`. Diesen Ordner brauchst du vorher. Die JSON-Datei selbst legt die App an.
3. Oben rechts auf das runde Profilbild oder die Initialen.
4. **Persönliche Einstellungen** oder **Einstellungen**.
5. Links **Sicherheit**.
6. Ganz nach unten zu **Geräte und Sitzungen** oder **App-Passwörter**.
7. Name des Passworts: `FamilyFlow`. **Neues App-Passwort erstellen**.
8. Das Passwort erscheint **einmal**. Sofort kopieren und in einen Passwortspeicher legen. Es ist nicht dein normales Nextcloud-Passwort. Das normale Passwort musst du der App nicht geben. Wenn du es schon eingetragen hast, in Nextcloud das App-Passwort neu erzeugen und das alte widerrufen.
9. Die Datei-URL wie im Beispiel zusammensetzen. `cloud.example.de` durch deine echte Adresse ersetzen.

### MagentaCLOUD

1. In der Hilfe der MagentaCLOUD nach „WebDAV“ suchen. Die Basisadresse nennt der Anbieter, oft eine `https://`-Adresse mit einem DAV-Pfad.
2. Lege in der Web-Oberfläche den Ordner `FamilyFlow` an, wenn das geht.
3. Hänge `/FamilyFlow/familyflow-daten.json` an die Basisadresse. Eine doppelte Schrägstrich-Stelle vermeiden.
4. Wenn Magenta ein App- oder Gerätepasswort anbietet, das verwenden. Sonst das Zugangspasswort, und es danach nur auf den Geräten der Familie lassen.
5. Erwarte, dass der Browser blockt, wenn Magenta keine CORS-Header sendet. Dann ist das kein Tippfehler in der URL. Nimm in dem Fall OneDrive, Dropbox oder Google Drive. Die App kann die Header des Anbieters nicht umgehen.

### STRATO HiDrive

1. Bei HiDrive anmelden → **Einstellungen** oder **Login & Sicherheit**.
2. Die WebDAV-Adresse kopieren. Sie beginnt mit `https://`.
3. In der Dateiablage den Ordner `FamilyFlow` anlegen.
4. Datei-URL: Basisadresse, dann `/FamilyFlow/familyflow-daten.json`.
5. Wenn HiDrive Anwendungs- oder Protokollpasswörter unterscheidet, das Passwort nehmen, das für WebDAV freigeschaltet ist. Nicht in Git schreiben, nicht in den Kopplungslink.
6. Dieselbe CORS-Einschränkung wie bei Magenta: ohne Header vom Server bleibt der Browser stumm. Die App sagt dann „Keine Verbindung“.

### NAS (Synology, QNAP und ähnlich)

1. Als Administrator anmelden, aber für die Familie danach ein **eigenes Benutzerkonto** anlegen, das nur den Ordner `FamilyFlow` beschreiben darf. Das Admin-Konto nicht in die App schreiben.
2. **Systemsteuerung → Dateidienste → WebDAV**.
3. WebDAV einschalten. **HTTPS** einschalten. Den Port merken. Bei Synology ist das oft `5006`.
4. Ein Zertifikat benutzen, dem der Browser vertraut. Bei einer selbst gebauten Adresse im Wohnzimmer: die `https://`-Adresse der NAS einmal direkt im Browser öffnen und nur dann eine Warnung akzeptieren, wenn du sicher bist, dass es deine NAS ist.
5. URL-Form:

    `https://nas.example.de:5006/FamilyFlow/familyflow-daten.json`

    Oder die lokale Adresse, zum Beispiel `https://192.168.1.20:5006/FamilyFlow/familyflow-daten.json`. Die FamilyFlow-App selbst kommt über `https`. Eine `http://`-NAS blockt der Browser oft als „gemischten Inhalt“. Lieber HTTPS.
6. Den Ordner `FamilyFlow` in File Station anlegen und dem Familienkonto Lese- und Schreibrecht geben.
7. CORS auf einer fertigen NAS ist meist **nicht** im normalen Menü. Ohne einen Reverse-Proxy, der die Header aus dem Nextcloud-Abschnitt setzt, funktioniert der Browserzugriff nicht. Dann ist die NAS als WebDAV-Ziel für diese App der falsche Ort, auch wenn der Finder oder Windows Explorer die NAS ganz normal öffnen. Die Explorer benutzen kein CORS. Der Browser schon.

### In der App

1. **Mehr → Cloud-Sync → WebDAV**.
2. **Datei-URL**, **Benutzername**, **Passwort** eintragen.
3. **Verbindung prüfen**.
   - „Die Datei ist erreichbar“: gut, es lag schon eine da.
   - „Verbindung steht. Die Datei fehlt noch“: auch gut. **Speichern und synchronisieren** legt sie an.
   - „401“ oder „403“: Name oder Passwort falsch, oder der Benutzer darf den Ordner nicht beschreiben.
   - „Keine Verbindung“ / CORS: der Server erlaubt die Webseite nicht. Siehe unten. Nochmal tippen ändert daran nichts.
4. Das Passwort liegt danach nur im lokalen Speicher dieses Browsers. **Gerät koppeln** übernimmt die URL, nicht das Passwort. Auf jedem Gerät einmal eintippen.

### CORS, damit der Browser darf

Der Server muss auf die Herkunft der App antworten. Nimm genau die Herkunft, die FamilyFlow anzeigt, zum Beispiel:

`Access-Control-Allow-Origin: https://deine-familyflow-adresse`

Weitere Header:

- `Access-Control-Allow-Methods: GET, PUT, OPTIONS`
- `Access-Control-Allow-Headers: Authorization, Content-Type, If-Match`
- `Access-Control-Expose-Headers: ETag`

Eine Vorabfrage `OPTIONS` ohne Benutzername muss mit Status **204** oder **200** durchgehen, sonst schickt der Browser `PUT` gar nicht los.

Bei Nextcloud setzt das meist der Webserver vor der Cloud (nginx oder Apache), nicht ein Häkchen in der Oberfläche. Eine enge Herkunft eintragen, nicht `*` zusammen mit Anmeldung: Browser lehnen `*` ab, sobald ein `Authorization`-Header dabei ist. Wer diese Zeilen nicht auf den Server schreiben kann, wählt einen der anderen drei Anbieter. Das ist keine halbe Einrichtung, sondern eine Grenze des Browsers.

Die App schickt beim Schreiben `If-Match` mit dem letzten ETag. Antworten zwei Geräte gleichzeitig, kommt Status 412. Ein weiterer Tipp auf **Synchronisieren** liest beide Stände und führt sie zusammen.

---

## 6. Als App installieren, Geräte koppeln, Sicherung

### Android

1. In **Chrome** die Adresse der App öffnen.
2. Menü mit den drei Punkten.
3. **App installieren** oder **Zum Startbildschirm hinzufügen**.
4. **Installieren** bestätigen.
5. Das Symbol **FamilyFlow** öffnen. Es gibt keine Browserleiste mehr. Die Anmeldung bei Google, Microsoft oder Dropbox öffnet sich trotzdem kurz im Kontofenster und kehrt zurück.

### iPhone und iPad

1. Die Adresse in **Safari** öffnen. In Chrome auf dem iPhone gibt es den nötigen Menüpunkt oft nicht.
2. Unten auf das **Teilen**-Symbol tippen (Quadrat, Pfeil nach oben).
3. In der unteren Reihe **Zum Home-Bildschirm** suchen. Gegebenenfalls nach rechts wischen.
4. **Hinzufügen**.
5. Ab iOS 16.4 funktionieren die Merkmale einer installierten Seite zuverlässiger als in einem normalen Tab. Die Daten bleiben trotzdem in diesem Safari-Profil. Ein zweites iPhone ist ein zweites Gerät und braucht den Kopplungslink, es teilt sich nicht magisch den Speicher.

### Weiteres Gerät

1. Cloud auf dem ersten Gerät muss schon eine Datei haben (Abschnitt 2, 3, 4 oder 5).
2. Dort **Mehr → Cloud-Sync** nach unten zu **Gerät koppeln**.
3. QR-Code mit der Kamera des neuen Geräts scannen **oder** **Link kopieren** und zum Beispiel in einen Messenger schicken, den nur die Familie liest.
4. Was im Link steht: Anbieter, öffentliche Client-ID oder App-Key, Datei-ID oder Pfad, bei OneDrive vielleicht der Freigabelink, bei WebDAV die Datei-URL.
5. Was **nicht** im Link steht: PIN, WebDAV-Passwort, Google-Passwort, Zugriffstoken.
6. Das neue Gerät öffnet die Seite und bietet **Verbinden**. Nach der Anmeldung übernimmt es die Familiendatei, wenn auf dem Gerät noch keine eigene Familie angelegt wurde.
7. Lege auf dem zweiten Gerät **nicht** zuerst eine zweite Familie mit anderen Kindern an und verbinde danach, außer ihr wollt beide Datenstände **zusammenführen**. Zusammenführen verliert keine Zeile: der neuere Zeitstempel gewinnt, Löschvermerke auch. Es kann aber zwei ähnliche Aufgaben nebeneinander geben. Sauberer ist: erst koppeln, dann ist die Familie schon da.

### Sicherung und DSGVO-Export

1. **Mehr → Datenschutz & DSGVO**.
2. **JSON exportieren.** Datei zum Beispiel in den Dateimanager oder in eine verschlüsselte Ablage legen. Darin sind Namen, Beträge, Aufgaben und die PIN-Prüfwerte. Nicht die PIN im Klartext, nicht die Cloud-Tokens, nicht das WebDAV-Passwort.
3. **CSV exportieren** für LibreOffice oder Excel. Trennzeichen ist das Semikolon, damit die deutsche Excel-Einstellung die Beträge nicht zerreißt. Dezimalzeichen ist das Komma.
4. Im **Verlauf** einen Monat wählen und **CSV für diesen Monat** oder **Drucken**. Die Druckansicht lässt die Leiste weg.
5. **Backup wiederherstellen** lädt eine früher exportierte JSON. Das ersetzt den Stand **auf diesem Gerät** und wird beim nächsten Sync in die Cloud-Datei geschrieben. Vorher eine frische JSON exportieren, falls der aktuelle Stand noch irgendwo fehlen könnte.
6. **Aufgaben aus CSV ergänzen.** Erste Zeile muss die Spalten nennen:

    `Aufgabe;Betrag;Typ;MaxProTag`

    Eine Zeile darunter zum Beispiel:

    `Tisch decken;0,50;täglich;1`

7. Elternbereich, ganz unten, **Alte Einträge bereinigen.** Datum wählen.
   - **Texte anonymisieren:** Beschreibungen vor diesem Tag werden zu „Aufgabe“, „Buchung“, „Einkauf“ oder „Auszahlung“. Beträge und damit der Saldo bleiben.
   - **Einträge löschen:** diese Zeilen gelten als gelöscht und fehlen im Saldo. Die App fragt extra nach, weil man das nicht aus Versehen wollen sollte.
8. **Lokale Daten löschen** leert nur diesen Browser: Familie, welche Cloud gewählt ist, Tokens, WebDAV-Passwort, Merker für die Kind-Auswahl. Die Datei bei Google, Microsoft, Dropbox oder auf dem Server bleibt. Die löscht ihr dort selbst, wenn die Familie die App nicht mehr nutzen will: in der Drive-/OneDrive-/Dropbox-Oberfläche die Datei `familyflow-daten.json` in den Papierkorb, oder auf dem WebDAV-Server dieselbe Datei löschen.

Offline zeigt die App den letzten auf dem Gerät gespeicherten Stand. Melden und Freigeben gehen auch ohne Netz in den lokalen Stand. Sobald die Verbindung wieder da ist, schiebt der runde Pfeil oder der automatische Lauf (etwa alle 45 Sekunden, solange die App sichtbar ist) die Änderung hoch. Zwei Geräte, die dasselbe geändert haben, werden zusammengerechnet, nicht überschrieben.

---

## Was du überall ignorieren kannst

- Client-Geheimnis, App-Secret, Zertifikate, „Client secret“, „Secret key“.
- Voller Drive-Zugriff, `Files.ReadWrite.All`, Admin-Zustimmung für eine private Familie.
- Logo, Nutzungsbedingungen-URL, Domain-Verifizierung, solange die App im Test nur eure Konten sieht.
- Jede Aufforderung, einen Schlüssel in dieses öffentliche Git-Repository zu schreiben. Die Datei `config.js` bleibt leer. IDs leben auf dem Gerät.
