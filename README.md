# FamilyFlow

Eine kleine Familien-App fürs Handy: Kinder melden erledigte Aufgaben, Eltern geben frei, das Guthaben und die Sparziele bleiben in der Familie.

Die Seite ist eine **statische PWA**. Sie läuft zum Beispiel über GitHub Pages. Es gibt **keinen eigenen Server**, **kein Abo** und **kein Google Apps Script**. Eine bestehende Google-Tabelle bleibt unangetastet. Wenn ihr wollt, legt die App eine **neue Datei** `familyflow-daten.json` in eurem eigenen Cloud-Speicher an.

Ausführlich, mit jedem Klick und den typischen Fehlermeldungen: [CLOUD-SYNC-ANLEITUNG.md](CLOUD-SYNC-ANLEITUNG.md). Dieselbe Hilfe steckt in der App unter **Mehr → Cloud-Sync** und **Mehr → Datenschutz & DSGVO** (aufklappen: „Klick für Klick“).

## Was die App kann

- Profile für mehrere Elternteile, jedes mit eigener PIN, und Kinder mit optionaler 4-stelliger PIN. Fünf falsche Versuche sperren nur dieses Profil für fünf Minuten.
- Aufgaben anlegen, ändern, archivieren oder löschen. Typen: täglich, wöchentlich, Pflicht, unbezahlte Familienpflicht, Bonus. Optional nur für ein Kind, „Alle – wer zuerst kommt“, Tageslimit und bis zu vier kurze Schritte.
- Teen-Modus pro Kind: ruhigere Kontenansicht. Vertrauensmodus: private Einkaufsnotizen sieht nur das Kind. Beim Freigeben kann ein kurzes Lob stehen.
- **Aufgaben des Tages** mit großen Flächen, Favoriten-Stern, Mengenwahl bis 20, Tages-Challenge (voreingestellt 10 %, änderbar) und sofortiger Rückmeldung.
- Guthaben-Karte mit Serie, einem **Streak-Joker pro Woche** und **Monatsprognose**.
- Drei Töpfe **Ausgeben / Sparen / Spenden** mit optionaler Aufteilung pro Kind und Umbuchung. Eltern-Zins auf den Spartopf, 0 bis 10 % im Monat, einmal pro Monat.
- Sparziele zeigen, wie viel noch fehlt und ungefähr wie viele Wochen Basis-Taschengeld oder Aufgaben das sind.
- Optionales Basis-Taschengeld pro Kind, wöchentlich oder monatlich. Derselbe Zeitraum wird nur einmal gebucht.
- Sparziele mit Bearbeiten, Löschen, „erreicht“, Notiz, Link und einer Verteilung des Guthabens der Reihe nach (nicht derselbe Euro auf jedem Ziel).
- Gemeinsame Teamziele, persönliche Meilensteine. Der Geschwister-Wettbewerb ist **aus** und lässt sich einschalten.
- Einkauf und Auszahlung getrennt, mit Vorschau, Teilbetrag und „Bis Datum“. Eltern können alle offenen Meldungen auf einmal freigeben, buchen, ändern, löschen und eine Freigabe rückgängig machen. Der Saldo bleibt stimmig.
- Monatsübersicht mit Filter, CSV und Druckansicht.
- Sync-Zeile („Nur auf diesem Gerät“ oder „Synchronisiert vor …“), Knopf zum Aktualisieren, Offline-Lesen über den Service Worker.

## Datenschutz in einem Satz

Daten liegen auf dem Gerät (IndexedDB) und, erst nach einem Tipp auf **Verbinden**, in eurer eigenen Datei bei Google Drive, OneDrive, Dropbox oder auf einem WebDAV-Server. Keine Tracker, keine externen Schriften, keine Skripte von einem CDN. PINs stehen nicht im Klartext in der Datei und nie im Kopplungslink.

---

## 1. App öffnen

Öffne die Adresse, unter der FamilyFlow veröffentlicht ist. Kopiere Weiterleitungs-URIs immer aus der App unter **Mehr → Cloud-Sync**, nicht aus einer ähnlich aussehenden Adresse.

Lokal aus diesem Ordner, zum Ausprobieren:

```bash
npm start
```

Dann im Browser `http://localhost:8080/` öffnen. Die Weiterleitungs-URI für die Cloud ist dann `http://localhost:8080/` (mit Schrägstrich am Ende). Die App zeigt die genaue Adresse unter **Mehr → Cloud-Sync** an. Kopiere immer den Wert aus der App, nicht einen ähnlich aussehenden.

## 2. Auf dem Handy als App installieren

**Android, Chrome**

1. Die Adresse oben öffnen.
2. Unten oder im Menü mit den drei Punkten **App installieren** oder **Zum Startbildschirm hinzufügen** tippen.
3. Bestätigen. Das Symbol **FamilyFlow** startet danach ohne Browserleiste.

**iPhone oder iPad**

1. Die Adresse in **Safari** öffnen (nicht in Chrome: dort fehlt „Zum Home-Bildschirm“).
2. Unten das Teilen-Symbol tippen (Quadrat mit Pfeil nach oben).
3. Nach unten scrollen und **Zum Home-Bildschirm** tippen.
4. Name stehen lassen, **Hinzufügen** tippen.

**Computer, Chrome oder Edge**

1. Seite öffnen.
2. Rechts in der Adresszeile das Installieren-Symbol anklicken, oder Menü → **FamilyFlow installieren**.

## 3. Erste Einrichtung, Klick für Klick

1. **Los geht's** tippen. **Demo ansehen** zeigt nur Beispieldaten (Kind 1, Kind 2, Elternteil ohne PIN) und speichert nichts in einer Cloud.
2. Familiennamen eintragen, zum Beispiel „Unsere Familie“. **Weiter**.
3. Elternprofil: Namen eintragen (zum Beispiel „Mama“). PIN mit 4 bis 8 Ziffern. Dieselbe PIN noch einmal. **Elternprofil hinzufügen**.
4. Für eine zweite Person dasselbe Formular noch einmal ausfüllen, mit anderem Namen und anderer PIN. **Weiter** geht erst, wenn mindestens ein Profil in der Liste steht.
5. Kind: Namen eintragen. Die 4-stellige PIN ist freiwillig. Leer lassen heißt: dieses Kind meldet ohne PIN. Mit PIN kann ein Geschwisterkind nicht unter diesem Namen melden. **Kind hinzufügen**. Weiteres Kind genauso. **Weiter**.
6. Optional unter **Basis-Taschengeld** Betrag, „pro Woche“ oder „pro Monat“ und **Ja**. Die Buchung heißt später „Basis-Taschengeld“ und entsteht nur einmal pro Woche bzw. Monat, auch wenn zwei Handys gleichzeitig offen sind.
7. Eine vorgeschlagene Aufgabe antippen oder selbst Name, Betrag und Typ eintragen (täglich, wöchentlich, pflicht, bonus). Tageslimit leer lassen heißt: kein Tageslimit; bei „wöchentlich“ gilt zusätzlich höchstens einmal pro Woche. **Fertig**.

Die PIN wird nur als Prüfwert gespeichert. Sie steht nicht in der JSON-Datei im Klartext und nicht im Kopplungslink.

## 4. Alltag

- **Heute:** Aufgabe antippen, **Melden**. Steht ein Tageslimit, lässt die App nicht mehr durch. Die Meldung wartet auf Freigabe und zählt noch nicht zum Guthaben.
- **Mehr → Eltern:** Profil antippen, PIN eintippen, **OK**. **Gutschreiben** oder **Ablehnen**. Darunter direkt buchen (Minus = Abzug), Einkauf oder Auszahlung, und bei den letzten Einträgen **Rückgängig**, **Bearbeiten** oder **Löschen**.
- **Sparen:** Ziel anlegen. Priorität 1 wird zuerst gefüllt. „Zurücklegen“ reserviert einen festen Betrag, höchstens bis zum Ziel und höchstens bis zum freien Guthaben. Teamziele sind gemeinsam; **Beisteuern** legt Geld darauf, ohne es als Ausgabe zu verbuchen, und zieht es vom frei verfügbaren Betrag ab.
- **Verlauf:** Monat wählen, **CSV für diesen Monat** oder **Drucken**.
- **Mehr → Darstellung:** hell, dunkel oder wie das System.

## 5. Cloud verbinden

Erst die Familie einrichten, dann **Mehr → Cloud-Sync**. Oben steht die **Weiterleitungs-URI dieses Geräts**. Die trägst du beim Anbieter ein. Danach in der App die öffentliche Client-ID oder den App-Key einfügen (nie ein Geheimnis), **Verbinden**, Zugang erlauben, **Neue Familiendatei anlegen**.

Für jeden Anbieter steht der komplette Weg auch in der App unter „Klick für Klick“. Hier die kurzen, vollständigen Folgen.

### Google Drive

1. Öffne [https://console.cloud.google.com/](https://console.cloud.google.com/) und melde dich mit dem Google-Konto an, dem die Datei gehören soll.
2. Oben auf den Projektnamen klicken → im Fenster **Neues Projekt**.
3. Name: `FamilyFlow`. **Erstellen**. Warten, bis dieses Projekt oben ausgewählt ist.
4. Menü (drei Striche) → **APIs und Dienste** → **Bibliothek**.
5. Suchen: `Google Drive API`. Öffnen → **Aktivieren**.
6. Menü → **APIs und Dienste** → **OAuth-Zustimmungsbildschirm**. In neueren Konsolen heißt das **Google Auth platform** → Zielgruppe.
7. Nutzertyp **Extern** (normale Gmail-Adresse). **Intern** nur bei einem bezahlten Workspace für eine ganze Organisation. **Erstellen**.
8. App-Name `FamilyFlow`, Support-E-Mail und Entwicklerkontakt: deine Gmail. Speichern.
9. Bereiche: **Bereich hinzufügen**. Den Umfang `https://www.googleapis.com/auth/drive.file` anhaken. Steht er nicht in der Liste, manuell einfügen. Aktualisieren, speichern. Nicht den vollen Drive-Zugriff nehmen.
10. **Testnutzer:** jede Gmail der Familie hinzufügen, die sich anmelden soll. Speichern.
11. Solange der Status **Testen** ist, gilt die Anmeldung nur für diese Personen und läuft nach 7 Tagen ab. Wenn der Probelauf klappt: **App veröffentlichen**. Für `drive.file` verlangt Google in der Regel keine Prüfung.
12. Menü → **APIs und Dienste** → **Anmeldedaten**.
13. **+ Anmeldedaten erstellen** → **OAuth-Client-ID**.
14. Anwendungstyp **Webanwendung**. Name `FamilyFlow Web`.
15. **Autorisierte JavaScript-Quellen:** die Herkunft, die die App anzeigt, und, nur für den lokalen Test, `http://localhost:8080`. Kein Pfad, kein Schrägstrich am Ende.
16. **Autorisierte Weiterleitungs-URIs:** die Weiterleitungs-URI aus der App und lokal `http://localhost:8080/`. Mit `https` und mit Schrägstrich am Ende. Am sichersten ist der Wert aus der App.
17. **Erstellen**. Die **Client-ID** kopieren (endet auf `.apps.googleusercontent.com`).
18. Das **Client-Geheimnis ignorieren**. Nicht in die App, nicht ins Git, nicht weitergeben.
19. In der App: **Mehr → Cloud-Sync → Google Drive**. Client-ID einfügen. **Mit Google verbinden**. Konto wählen, das als Testnutzer eingetragen ist. Zugriff erlauben.
20. **Neue Familiendatei anlegen**. Die App erzeugt `familyflow-daten.json` neu in „Meine Ablage“.
21. **In Google Drive öffnen und teilen** → **Teilen** → Familie als **Bearbeiter**.
22. Weitere Geräte am zuverlässigsten mit **demselben Google-Konto**. `drive.file` sieht nur Dateien, die diese App selbst angelegt hat. Ein zweites Google-Konto bekommt die geteilte Datei oft nicht zu sehen, auch wenn sie in Drive geteilt ist.

### Microsoft OneDrive

1. Öffne [https://entra.microsoft.com/](https://entra.microsoft.com/) (oder [portal.azure.com](https://portal.azure.com/) und dort nach „App-Registrierungen“ suchen).
2. **Anwendungen → App-Registrierungen → Neue Registrierung**.
3. Name: `FamilyFlow`.
4. Kontotyp: **Konten in einem beliebigen Organisationsverzeichnis und persönliche Microsoft-Konten**.
5. Umleitungs-URI: Plattform **Single-Page-Application (SPA)**, nicht „Web“. URI: der Wert aus der App (lokal `http://localhost:8080/`).
6. **Registrieren**.
7. Auf der Übersicht **Anwendungs-ID (Client)** kopieren. Das ist die UUID. Nicht die Verzeichnis-ID und nicht die Objekt-ID.
8. Links **Authentifizierung**. Die URI muss unter **Single-Page-Application** stehen. Steht sie unter **Web**, dort löschen und unter SPA neu eintragen. Speichern.
9. Kontrollkästchen für das implizite Token **leer lassen**. Die App benutzt PKCE.
10. **API-Berechtigungen → Berechtigung hinzufügen → Microsoft Graph → Delegierte Berechtigungen**.
11. `Files.ReadWrite` suchen, nur dieses Kästchen, **Berechtigungen hinzufügen**. Nicht `Files.ReadWrite.All`.
12. **Administratorzustimmung** bei einem privaten Microsoft-Konto ignorieren, wenn der Knopf grau ist.
13. Unter **Zertifikate und Geheimnisse** nichts anlegen. Kein Clientschlüssel.
14. In der App: **OneDrive**, Anwendungs-ID einfügen, **Mit Microsoft verbinden**, Anmeldung bestätigen, **Neue Familiendatei anlegen**.
15. Optional **Freigabelink erzeugen**. Diesen Link nur an die Familie schicken. Wer ihn hat, kann die Datei ändern.
16. Das nächste Gerät öffnet den Kopplungslink aus **Gerät koppeln** und meldet sich mit einem Konto an, das die Datei sehen darf.

### Dropbox

1. Öffne [https://www.dropbox.com/developers/apps](https://www.dropbox.com/developers/apps).
2. **Create app**.
3. **Scoped access**.
4. **Full Dropbox**, damit ein Pfad wie `/familyflow-daten.json` oder ein gemeinsamer Ordner geht. **App folder** nur, wenn die Datei ausschließlich unter `Apps/Dein-App-Name` liegen soll.
5. Name: `FamilyFlow`. Ist der Name weltweit vergeben, einen Zusatz anhängen. **Create app**.
6. Reiter **Permissions**: `files.content.read` und `files.content.write` ankreuzen. Unten **Submit**. Ohne Submit gelten die Häkchen nicht.
7. Reiter **Settings**, bei OAuth 2 unter **Redirect URIs** die Weiterleitungs-URI aus der App eintragen und **Add**. Lokal zusätzlich `http://localhost:8080/`.
8. **App key** kopieren. **App secret** ignorieren.
9. In der App: **Dropbox**, App-Key einfügen, Pfad so lassen oder zum Beispiel `/Familie/familyflow-daten.json` eintragen. **Mit Dropbox verbinden**. **Neue Familiendatei anlegen**.
10. In Dropbox den Ordner **teilen** mit Recht **kann bearbeiten**. Auf den anderen Geräten denselben App-Key und den Pfad eintragen, so wie der Ordner dort heißt.

### WebDAV (Nextcloud, ownCloud, MagentaCLOUD, STRATO HiDrive, NAS)

Die Datei-URL muss auf die **Datei** zeigen, nicht nur auf den Ordner. Beispiel Nextcloud:

`https://cloud.example.de/remote.php/dav/files/BENUTZERNAME/FamilyFlow/familyflow-daten.json`

1. Den Ordner `FamilyFlow` vorher in der Cloud anlegen. Die Datei erzeugt die App beim ersten Speichern.
2. **Nextcloud:** Profilbild → Einstellungen → **Sicherheit** → ganz unten **App-Passwort** mit dem Namen `FamilyFlow` erstellen. Dieses Passwort kopieren. Das normale Login-Passwort musst du nicht hergeben.
3. **MagentaCLOUD:** In der Hilfe des Anbieters die WebDAV-Adresse nachsehen und `/FamilyFlow/familyflow-daten.json` anhängen. Wenn es ein Gerätepasswort gibt, das benutzen.
4. **STRATO HiDrive:** In den HiDrive-Einstellungen die WebDAV-Adresse kopieren, Ordner anlegen, Datei-URL zusammensetzen. App-Passwort bevorzugen, falls HiDrive eines anbietet.
5. **NAS (zum Beispiel Synology):** Systemsteuerung → Dateidienste → WebDAV mit HTTPS einschalten (oft Port 5006). URL etwa `https://deine-adresse:5006/FamilyFlow/familyflow-daten.json`. Ein eigenes Benutzerkonto, nicht das Admin-Konto.
6. In der App: **WebDAV**, URL, Benutzername, Passwort. **Verbindung prüfen**, dann **Speichern und synchronisieren**.
7. Das Passwort bleibt nur in diesem Browser. Es steht nicht im QR-Code.
8. Auf jedem weiteren Gerät die URL aus dem Kopplungslink übernehmen und Benutzername plus Passwort neu eintragen.

**CORS:** Der Browser fragt den Cloud-Server, ob die Herkunft der App zugreifen darf. Viele fertige Dienste (oft MagentaCLOUD, HiDrive, eine NAS ohne Extra-Einstellung) sagen Nein. Dann erscheint „Keine Verbindung“ und in der Browser-Konsole steht CORS. Daran kann die App nichts ändern. Nextcloud kannst du selbst einstellen. Nötige Antwort-Header:

- `Access-Control-Allow-Origin:` genau die Herkunft, die die App anzeigt
- `Access-Control-Allow-Methods: GET, PUT, OPTIONS`
- `Access-Control-Allow-Headers: Authorization, Content-Type, If-Match`
- `Access-Control-Expose-Headers: ETag`

`OPTIONS` muss ohne Anmeldung mit Status 204 durchgehen. Wer den Server nicht verwaltet, nimmt Google Drive, OneDrive oder Dropbox.

## 6. Weiteres Gerät koppeln

1. Auf dem eingerichteten Gerät **Mehr → Cloud-Sync**, unten **Gerät koppeln**.
2. Den QR-Code mit der Kamera des neuen Geräts öffnen oder **Link kopieren**.
3. Der Link enthält Anbieter, Client-ID und Datei-ID oder Pfad. **Keine PIN, kein Passwort, kein Zugriffstoken.**
4. Auf dem neuen Gerät anmelden. Liegt dort noch keine Familie, übernimmt die App die Datei. Liegen auf beiden Seiten Einträge, führt **Synchronisieren** sie über die Zeitstempel zusammen. Eine Löschung trägt ein `deleted` und setzt sich durch, wenn sie neuer ist als die letzte Änderung.

## 7. Export, Bereinigen, dieses Gerät leeren

**Mehr → Datenschutz & DSGVO**

- **JSON exportieren:** die ganze Familiendatei, inklusive PIN-Prüfwerte, ohne Cloud-Anmeldung.
- **CSV exportieren:** alle Bewegungen, Semikolon, Komma als Dezimalzeichen.
- **Backup wiederherstellen:** ersetzt den Stand auf diesem Gerät. Der nächste Sync schreibt ihn in die Cloud-Datei.
- **Aufgaben aus CSV ergänzen.** Erste Zeile: `Aufgabe;Betrag;Typ;MaxProTag`. Beispielzeile: `Tisch decken;0,50;täglich;1`.
- **Alte Einträge bereinigen** (im Elternbereich): Datum wählen. **Texte anonymisieren** lässt Beträge stehen. **Einträge löschen** nimmt sie aus dem Saldo. Beides fragt noch einmal nach.
- **Lokale Daten löschen:** nur dieses Gerät, inklusive Anmeldung und WebDAV-Passwort. Die Datei beim Anbieter bleibt, bis ihr sie dort selbst löscht.

## Technik und Tests

```bash
npm install
npm test
npm run test:browser
```

`npm test` prüft Saldo, PINs, Basis-Taschengeld, Ziel-Verteilung, Zusammenführen bei Konflikten und die Adapter für Google Drive, OneDrive, Dropbox und WebDAV mit einem nachgebauten `fetch`. `test:browser` öffnet die App in Chrome, geht die Ersteinrichtung durch und prüft Mobil- und Desktop-Ansicht, Manifest und den Offline-Start.

Der QR-Code stammt aus `vendor/qrcode.js` (Kazuhiko Arase, MIT-Lizenz) und wird nicht von einem CDN geladen.

In diesem Repository stehen keine echten Client-IDs, keine PINs und keine Familiendaten. `config.js` darf optional leere Vorgaben enthalten; trag echte IDs nur in der App auf dem Gerät ein.
