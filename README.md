# Hjärtvalv

Ett turbaserat pusselspel i NES-anda, gjort för mobilen men spelbart på dator. Samla alla hjärtan, öppna kistan, ta juvelen och hitta ut, utan att hamna i ett stenögas blicklinje.

**Spela:** https://jmai80.github.io/valve/

## Så spelar du

1. Ta alla hjärtan i valvet.
2. Kistan öppnas. Kliv på den och ta juvelen, så försvinner alla monster.
3. Gå ut genom dörren.

Allt rör sig bara när du rör dig. Varje steg, skott eller väntan är ett drag, och monstren svarar efter varje drag. Ångra tar tillbaka senaste draget, även efter att du dött, och varje bana har ledtrådar bakom lampknappen.

Faror syns alltid i förväg. Stenögonens blicklinjer lyser rött, och en vaken skalle markerar rutan den ska gå till. Den tar dig bara om den siktar på rutan du står på och du står kvar.

| | Mobil | Tangentbord |
|---|---|---|
| Gå | Styrkorset eller svep på brädet | Piltangenter eller WASD |
| Vänta ett drag | Mittknappen i styrkorset | Q eller punkt |
| Skjut | Skjut | Mellanslag |
| Ångra | Ångra | Z |
| Börja om | Pilen uppe till höger | R |
| Ledtråd | Lampan | H |

## Banor

| | Bana | Nytt |
|---|---|---|
| 1 | Korsdraget | Block, stenögon och träd |
| 2 | Äggbron | Skott, ägg, flottar och Sömnisen |
| 3 | Benvalvet | Vaktögat och skallarna |
| 4 | Slussarna | Enkelriktade pilplattor |
| 5 | Flottarna | Två flottar och snäv timing |
| 6 | Kärnvalvet | Allt på en gång |
| 7 | Vadstället | Flod, pilrad och en enda mittpassage |
| 8 | Ventilerna | Enkelriktade ventiler och block som inte går att ångra |
| 9 | Stenväktarna | Tre block, två statyer och hjärtan i vägen |
| 10 | Mittgången | Allt genom samma lucka, upp och ner |

Banorna blir svårare för varje steg, och bana 7–10 är rena pussel utan monster som jagar dig. Alla är kontrollerade med lösaren i `tools/solve.js`, som bevisar att de går att klara. `tools/analyze.js` går igenom alla nåbara lägen i en bana och mäter hur många av dem som inte längre går att vinna, och hur många drag längs lösningen som kan förstöra den.

## Utveckling

Spelet är vanlig JavaScript och HTML5 Canvas utan ramverk eller beroenden. Källkoden ligger i `src/` och byggs till en enda fristående `index.html` i repots rot, som GitHub Pages serverar.

```
src/
  engine.js    spelmotorn: regler, monster, blickar (delas med lösaren)
  levels.js    banorna
  sprites.js   pixelgrafiken, ritad i kod
  game.js      rendering, kontroller, ljud och skärmar
  style.css
  index.html   mall som byggskriptet fyller i
tools/
  solve.js     lösare (bredden först och A*)
  show.js      spelar upp en lösning som text
  analyze.js   mäter hur förlåtande en bana är (döda lägen och fällor)
  test.js      regeltester för motorn
build.js       bygger index.html
```

Kräver Node 18 eller senare.

```sh
npm run build        # bygg index.html efter ändringar i src/
npm test             # regeltester
npm run solve        # kontrollera att alla banor går att lösa
npm run solve 4      # bara bana 4
node tools/solve.js 6 astar   # snabbare sökning för stora banor
node tools/show.js 4 5        # visa lösningen för bana 4, vart femte drag
node tools/analyze.js 8       # döda lägen och fällor i bana 8
```

### Banformat

Varje bana är 13 × 13 tecken i `src/levels.js`:

| Tecken | Betydelse | Tecken | Betydelse |
|---|---|---|---|
| `#` | mur eller sten | `P` | start |
| `T` | träd | `H` | hjärta |
| `~` | vatten | `S` | stjärnhjärta (ger två skott) |
| `^ > v <` | pilplatta | `B` | kristallblock |
| `C` | kista | `w` | mask |
| `D` | dörr (i ytterväggen) | `M` | stirrare (stenöga) |
| `L` | sömnis | `K` | skalle |
| `u r d l` | vaktöga som börjar gå upp, höger, ner eller vänster | `.` | golv |

Kör lösaren efter varje ändring i en bana. En bana som inte går att lösa ger `EJ LÖST`.
