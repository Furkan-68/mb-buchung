# Brilliant-Workspace Mecmua Bochum

Diesen Ordner in Brilliant als lokalen Workspace öffnen.

## Bekannte fehlende Komponentenverknüpfungen

Beide Instanzen in `Mobil/Alle Ansichten.bl` verweisen auf den nicht vorhandenen Quellcanvas `Mobil/Kalendereintrag.bl` und dessen Komponenten-Master `6b4f7c0c141223e3`:

| Board | Instanz-ID |
| --- | --- |
| Kalendereintrag · Formular gescrollt | `aa9a35cb96f46507` |
| Kalendereintrag · Datum wählen | `5a5a67ed857eea19` |

Die Verweise fehlten bereits im Ausgangsprojekt. Die gespeicherten Instanzinhalte sind eingebettet und bleiben erhalten; sie ersetzen den verknüpften Master nicht. Für die Reparatur muss der ursprüngliche Master wiederhergestellt oder müssen beide Instanzen auf einen überprüften Master neu verknüpft werden.
