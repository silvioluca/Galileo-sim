# Galileo Sim

Laboratori di fisica interattivi in 3D, pensati per GitHub Pages: solo file statici, nessuna compilazione.

## Laboratori

I laboratori non sono numerati: la pagina iniziale li raggruppa per branca della fisica, con un filtro (anche dall'indirizzo, per esempio `index.html#ottica`) e due viste, a elenco o a griglia.

| Branca | Titolo | Tema | Cartella |
|--------|--------|------|----------|
| Strumenti di misura | Il calibro: corsoio, palmer, forcella | Lunghezze | `labs/calibro/` |
| Meccanica | Il moto di caduta | Cinematica | `labs/caduta/` |
| Meccanica | Il piano inclinato | Dinamica | `labs/piano/` |
| Meccanica | Il moto di rotolamento | Rotazione | `labs/rotolamento/` |
| Meccanica | Il pendolo | Oscillazioni | `labs/pendolo/` |
| Meccanica | La brachistocrona e la tautocrona | Curve di discesa | `labs/brachistocrona/` |
| Meccanica | Il moto parabolico | Cinematica | `labs/parabolico/` |
| Meccanica | Il moto circolare | Dinamica | `labs/circolare/` |
| Meccanica | Il pendolo di Foucault | Rotazione della Terra | `labs/foucault/` |
| Meccanica | La guidovia | Dinamica e urti | `labs/guidovia/` |
| Fluidi | Caduta in un fluido viscoso | Viscosità | `labs/viscosita/` |
| Fluidi | La spinta di Archimede | Idrostatica | `labs/archimede/` |
| Fluidi | La legge di Stevino | Idrostatica | `labs/stevino/` |
| Fluidi | Il principio di Bernoulli | Fluidi in moto | `labs/bernoulli/` |
| Termodinamica | Il calorimetro | Calorimetria | `labs/calorimetro/` |
| Onde | Le onde stazionarie | Corde e tubi sonori | `labs/onde/` |
| Onde | La vaschetta ondoscopica | Onde sull'acqua | `labs/vaschetta/` |
| Onde | Le figure di Chladni | Lamine vibranti | `labs/chladni/` |
| Ottica | La macchina fotografica | Ottica geometrica | `labs/fotocamera/` |
| Ottica | Il prisma ottico | Ottica geometrica | `labs/prisma/` |
| Ottica | Lenti e immagini | Ottica geometrica | `labs/lenti/` |
| Ottica | Il kit di ottica | Raggi luminosi | `labs/kit-ottica/` |
| Ottica | La rifrazione della luce | Rifrazione | `labs/rifrazione/` |
| Ottica | La polarizzazione della luce | Polarizzazione | `labs/polarizzazione/` |
| Ottica | Interferenza e diffrazione | Ottica ondulatoria | `labs/interferenza/` |
| Ottica | L'esperimento di Fizeau | Velocità della luce | `labs/fizeau/` |
| Elettricità | L'elettrizzazione | Elettrostatica | `labs/elettrizzazione/` |
| Elettricità | La gabbia e il pozzo di Faraday | Elettrostatica | `labs/gabbia-faraday/` |
| Elettricità | Il generatore di Van de Graaff | Elettrostatica | `labs/van-de-graaff/` |
| Elettricità | La macchina di Wimshurst | Elettrostatica | `labs/wimshurst/` |
| Elettricità | Le leggi di Ohm | Circuiti | `labs/ohm/` |
| Elettricità | Resistenze in serie e in parallelo | Circuiti | `labs/circuiti/` |
| Elettricità | Il circuito RC | Circuiti | `labs/rc/` |
| Elettricità | Corrente continua e alternata | Corrente alternata | `labs/corrente-alternata/` |
| Elettricità | Il circuito RLC | Corrente alternata | `labs/rlc/` |
| Magnetismo | Il campo magnetico | Campo magnetico | `labs/campo-magnetico/` |
| Magnetismo | Le esperienze di Ørsted, Ampère e Faraday | Forze magnetiche | `labs/ampere-faraday/` |
| Magnetismo | La forza di Lorentz | Forze magnetiche | `labs/lorentz/` |
| Magnetismo | La legge di Faraday-Neumann-Lenz | Induzione elettromagnetica | `labs/faraday-neumann-lenz/` |
| Magnetismo | La corrente di spostamento | Equazioni di Maxwell | `labs/corrente-spostamento/` |
| Astronomia | I satelliti | Gravitazione | `labs/satelliti/` |
| Astronomia | Il sistema solare | Gravitazione | `labs/sistema-solare/` |
| Astronomia | Le eclissi | Eclissi | `labs/eclissi/` |

## Provarlo in locale

I moduli JavaScript richiedono un server HTTP (aprire `index.html` con doppio clic non basta):

```bash
python -m http.server 8000
# poi apri http://localhost:8000/
```

## Pubblicarlo su GitHub Pages

1. Crea un repository su GitHub e carica il contenuto di questa cartella.
2. Nel repository: **Settings → Pages → Build and deployment → Deploy from a branch**, ramo `main`, cartella `/ (root)`.
3. Dopo un minuto il sito è su `https://<utente>.github.io/<repository>/`.

Tutti i percorsi sono relativi, quindi il sito funziona sia alla radice del dominio sia in una sottocartella. Il file `.nojekyll` dice a GitHub di servire i file così come sono.

## Struttura

```
index.html                 pagina iniziale: laboratori per branca, filtro, vista a elenco o a griglia
assets/                    icona e copertine
shared/                    codice comune a tutti i laboratori
  css/lab.css              stile: pannello, controlli, riquadri, etichette
  js/stage.js              renderer, luci da studio, pavimento a griglia, post-produzione, contorno degli oggetti in moto
  js/plotview.js           il grafico del riquadro si apre in grande (clic, tasto G, pulsante «Grafico» sui telefoni)
  js/geo.js                solidi di rivoluzione, sezioni, texture procedurali
  js/controls.js           cursori, interruttori e selettori del pannello
  js/tags.js               etichette agganciate alla scena 3D
  js/color.js              dalla lunghezza d'onda al colore (CIE 1931, sRGB)
  js/lines.js              linee "spesse" con buffer riutilizzabili (anche aggiornati solo nella parte nuova)
  js/spark.js              la scintilla elettrica: canale frastagliato con i rami, nucleo bianco e alone viola, lampo con i ritorni (elettrostatica)

Strumenti di misura
labs/calibro/              il calibro: a corsoio (a nonio, digitale, a orologio), palmer, a forcella
  js/physics.js            noni decimale, ventesimale e cinquantesimale, letture del digitale (mm e pollici), del quadrante e del palmer (bussola e tamburo), pezzi con le misure vere e l'ovalizzazione, contatti, errore di zero, forcella Ø 20 h7 con il lotto di alberi, media e semidispersione
  js/rig.js                calibro d'acciaio da 150 mm con tacche e numeri incisi come geometria, becchi incrociati, cursore con il nonio, il display (tasti ON/OFF, ZERO, mm/in) o il quadrante con la cremagliera, rotella, vite di bloccaggio, asta di profondità; palmer 0–25 mm con arco smaltato, bussola, tamburo, frizione; forcella P/NP con albero sui prismi a V; cilindro, sfera, moneta, tubo, anello, rondella, foro cieco in sezione, gradino, sostegno con il morsetto
  js/lcd.js                cifre a sette segmenti del display, nel 3D e nel riquadro
  js/ui.js, main.js        controlli, cursore e tamburo trascinabili, lettura ingrandita per ogni strumento (lente sul nonio, display, quadrante, bussola e tamburo, campo di tolleranza), esercizio di lettura, grafico delle misure annotate o del lotto

Meccanica
labs/caduta/               il moto di caduta
  js/fall.js               pianeti, oggetti, gravità + resistenza dell'aria + Archimede (Runge–Kutta 4)
  js/rig.js                asta graduata con piede a botte, sganci, oggetti, cronometro a LED
  js/ui.js, main.js
labs/piano/                il piano inclinato
  js/incline.js            carrello e blocco (attrito statico e dinamico), molla, respingente, fotocellule, campanelli
  js/rig.js                tavola incernierata con sostegno, goniometro, righello, fermo, fotocellule e cronometro, campanelli, dinamometro, corpi
  js/ui.js, main.js
labs/rotolamento/          il moto di rotolamento
  js/rolling.js            sfere, cilindro, anello, ruota su binari, pattino; rotolamento e strisciamento, effetto, velocità dei punti
  js/rig.js                tavola a cinque corsie con sostegno, lanciatori a molla, pioli a scomparsa, binari, traguardo con fotocellule, traiettorie
  js/ui.js, main.js
labs/pendolo/              il pendolo
  js/pendulum.js           pendolo semplice (sfera e filo) e fisico (asta, disco, anello); aria, perno, fotocellula, periodo esatto (agm)
  js/rig.js                sostegno con braccio, morsetti del filo e perno, goniometro, corpi forati, fotocellule a forcella, cronometro, confronti
  js/ui.js, main.js
labs/brachistocrona/       la brachistocrona e la tautocrona
  js/physics.js            curve (cicloide, arco, parabola, gomito, curva libera), pallina che rotola, striscia o si stacca, ricerca del tempo minimo, pendolo cicloidale
  js/rig.js                piste di tondini con elettromagneti, fotocellule e paracolpi, pannello quadrettato, cerchio generatore, punti da trascinare; telaio con le ganasce e i due pendoli, cronometro
  js/ui.js, main.js
labs/parabolico/           il moto parabolico
  js/proj.js               palline, aria, rimbalzi e rotolamento, urto col barattolo, mira, discesa sulla rampa di Galileo (Runge–Kutta 4)
  js/rig.js                lanciatore a molla con goniometro, pozzetto, metro, asta, bersagli
  js/galileo.js            il piano curvo in legno di Galileo: rampa intarsiata, tavola con la parabola, base
  js/ui.js, main.js
labs/circolare/            il moto circolare
  js/circ.js               motore, dischi (braccio, cuscino d'aria, volo, pavimento), fotocellula
  js/rig.js                piattaforma rotante, braccio con sensore, centralina, lampada e schermo
  js/ui.js, main.js
labs/foucault/             il pendolo di Foucault
  js/pendulum.js           pendolo sferico nel riferimento della Terra (Coriolis con Ω intero, g(φ), aria), spinta, anello di Charron, piano misurato
  js/rig.js                quadrante con rosa dei venti, peso d'ottone, filo, travi e anello in alto, paletto col filo da bruciare, birilli, traccia
  js/ui.js, main.js
labs/guidovia/             la guidovia
  js/track.js              carrelli sul cuscino d'aria, urti molla–smorzatore e velcro, filo e carrucola, fotocellule (Runge–Kutta 4)
  js/rig.js                banco, rotaia triangolare con spessori, carrelli, fotocellule e cronometro, carrucola, soffiante
  js/ui.js, main.js
Fluidi
labs/viscosita/            caduta in un fluido viscoso
  js/viscous.js            fluidi (glicerina–acqua di Cheng, oli, miele) e sfere; Stokes con correzione di Reynolds, pareti (Francis), massa aggiunta
  js/rig.js                tubo di vetro col liquido, sostegno, segni del tratto di misura, termometro, sfere
  js/ui.js, main.js
labs/archimede/            la spinta di Archimede
  js/hydro.js              liquidi e materiali, volume immerso (esatto da dritti, tabulato da inclinati), molla, livello, vaso a sfioro, secchiello
  js/rig.js                sostegno, dinamometro a molla, corpi, becher graduato, vaso a sfioro su elevatore, becherino, bilancia elettronica
  js/ui.js, main.js
labs/stevino/              la legge di Stevino
  js/physics.js            pressione per strati, manometro a U, vasi di rivoluzione e rete dei vasi comunicanti, tubo a U con due liquidi, forze sul fondo e sulle pareti, atmosfera standard e barometro
  js/rig.js                vasca con la capsula girevole e il tubicino, manometro, cinque vasi con i rubinetti, tubo a U, quattro vasi con il pistone sulla cella di carico, barometro con tre tubi, frecce della pressione
  js/ui.js, main.js
labs/bernoulli/            il principio di Bernoulli
  js/flow.js               tubo di Venturi (continuità, bilancio dell'energia con attrito di Darcy e perdite localizzate, portata), getto d'aria e pallina
  js/rig.js                pannello con la scala, serbatoio a livello costante, tubo trasparente, tubicini e tubi di Pitot, valvola, becher, aspiratore; asciugacapelli, pallina, fumo, asta
  js/ui.js, main.js

Termodinamica
labs/calorimetro/          il calorimetro
  js/physics.js            scambi di calore fra acqua, vaso, campione, ghiaccio e aria (con l'evaporazione), ritardo della sonda, estrapolazione ad aree uguali, riscaldatore elettrico, mulinello di Joule, bilanci dell'energia, acqua nel bicchiere inclinato
  js/rig.js                calorimetro in spaccato con il coperchio a due metà, agitatore e sonda; rotaia con il carrello, bicchiere che versa, piastra, acqua bollente, cubetti di ghiaccio, vapore; resistenza e alimentatore; mulinello di Joule con recipiente di rame, tamburo, carrucole, pesi e righelli
  js/ui.js, main.js

Onde
labs/onde/                 le onde stazionarie
  js/waves.js              equazione delle onde smorzata alle differenze finite (corda e colonna d'aria), soluzione a regime, stroboscopio
  js/rig.js                tavolo, vibratore, corda, carrucola e pesi, generatore di funzioni, stroboscopio; tubo a cannocchiale, altoparlante, particelle, polvere di sughero
  js/ui.js, main.js
labs/vaschetta/            la vaschetta ondoscopica
  js/ripple.js             dispersione delle increspature (gravità e tensione superficiale), interferenza e diffrazione di Huygens, Doppler
  js/tank.js               l'acqua nella scheda grafica: equazione delle onde su 400 × 400 celle, pareti, sorgenti, la luce sul foglio
  js/rig.js                vasca col fondo di vetro, generatore di vibrazioni su sostegno con braccio, punte e barra, carrello, ostacoli, spiagge, lampada, foglio; specchio a 45° e schermo
  js/ui.js, main.js
labs/chladni/              le figure di Chladni
  js/plate.js              lamine (forme, materiali), modi propri con il metodo di Ritz (polinomi di Legendre, quadratura di Gauss), morsetto
  js/eigen.js              autovalori di matrici simmetriche (Householder e QL)
  js/worker.js             il calcolo dei modi in un thread a parte
  js/field.js              risposta forzata al vibratore, sintesi del campo sulla griglia, scelta del modo che suona con l'archetto e il dito
  js/sand.js               i granelli: salti dove la lamina accelera più di g, strisciamento verso i nodi, frane, licopodio verso i ventri, caduta dal bordo
  js/rig.js                lamina deformabile, vibratore, generatore con display, cavi, sostegno con morsetto, archetto, dito, granelli, linee nodali
  js/ui.js, main.js

Ottica
labs/fotocamera/           la macchina fotografica
  js/optics.js             prescrizioni ottiche, tracciamento reale dei raggi, analisi parassiale
  js/cameraModel.js        modello 3D procedurale della fotocamera e spaccato
  js/photo.js              la fotografia: campionamento della pupilla e del tempo di posa, sviluppo
  js/rays.js, subjects.js, overlays.js, ui.js, main.js
labs/prisma/               il prisma ottico
  js/prism.js              vetri (Sellmeier), righe delle lampade, tracciamento con Snell e Fresnel, spettro
  js/apparatus.js          lampada, piattaforma, schermo ad arco, spettroscopio
  js/beams.js              i fasci colorati nell'aria e le linee di costruzione
  js/ui.js, main.js
labs/lenti/                lenti e immagini
  js/optics.js             lenti vere (curvature, spessori, vetri BK7 e F2), matrici ABCD, punti cardinali, raggi esatti, fuoco migliore
  js/render.js             l'immagine sullo schermo seguendo i raggi nella GPU (accumulata), il vetro che mostra cosa c'è dietro
  js/bench.js              banco ottico, lampada con la F o collimatore, portalenti, diaframma, schermo
  js/rays.js               raggi principali, raggi veri, asse, fuochi, oggetto e immagine
  js/ui.js, main.js
labs/kit-ottica/           il kit di ottica da lavagna
  js/shapes.js             i pezzi del kit (segmenti e archi), indice dell'acrilico (Sellmeier), focali nominali
  js/trace.js              raggi in 2D: Snell, Fresnel, riflessione totale, specchi, fuoco dei raggi usciti
  js/board.js              lavagna su cavalletto, foglio goniometrico, laser magnetico, pezzi di acrilico, manopola
  js/beams.js              i raggi laser sul foglio, normali, angoli, prolungamenti
  js/ui.js, main.js
labs/rifrazione/           la rifrazione della luce
  js/optics.js             mezzi (Cauchy), Snell e Fresnel, tracciamento del fascio con i riflessi parziali e la riflessione totale
  js/scenes.js             la vasca (pareti di vetro, liquido, olio, getto della fontana di Torricelli) e il disco ottico di Hartl
  js/rig.js                acquario su sollevatore, laser su sostegno, goniometro sul vetro, disco graduato con il mezzo cilindro, fasci e macchie di luce
  js/ui.js, main.js
labs/polarizzazione/       la polarizzazione della luce
  js/optics.js             vettori di Stokes e matrici di Mueller, luce bianca per lunghezze d'onda, zucchero, Fresnel e Brewster, sforzi nel disco compresso, tabella dei colori del polariscopio
  js/rig.js                banco ottico con montature graduate, lamine, tubo dello zucchero, schermo e fotometro; piatto girevole con la lastra e il laser; scatola luminosa, pressa e finestra dell'analizzatore (shader); fasci e frecce del campo elettrico
  js/ui.js, main.js
labs/interferenza/         interferenza e diffrazione
  js/wave.js               ottica ondulatoria: integrale di Collins, FFT, funzioni di Bessel, colore
  js/solver.js             dalle soluzioni alle tabelle per la GPU; foglio di luce lungo il banco
  js/pattern.js            shader della figura sullo schermo e del foglio di luce
  js/bench.js              modello 3D del banco ottico
  js/ui.js, main.js
labs/fizeau/               l'esperimento di Fizeau
  js/fizeau.js             tempo di andata e ritorno, eclissi, luce che torna (serie di Fourier), misura di c
  js/rig.js                apparato del 1849 (legno e ottone) e versione moderna (laser, telecamera, tachimetro laser), fasci con gli impulsi
  js/ui.js, main.js

Elettricità
labs/elettrizzazione/      l'elettrizzazione
  js/physics.js            serie triboelettrica e strofinio, bacchette isolanti a tratti, campo esatto dei segmenti carichi con le immagini sotto il piano, elettroscopi come conduttori in due parti (sfera e foglie o ago) con la terra, angolo di equilibrio, pendolino e pezzetti di carta polarizzati
  js/rig.js                elettroscopio a foglie d'oro nel vaso di vetro, elettroscopio di Kolbe con custodia, ago e quadrante, pendolino su filo di seta, carta su un blocchetto di legno, bacchette di vetro e di plastica, panni di seta e di lana, presa di terra con il filo e la pinza a coccodrillo, segni + e −
  js/ui.js, main.js        controlli, bacchetta da trascinare, strofinio animato, schema delle cariche, grafici
labs/gabbia-faraday/       la gabbia e il pozzo di Faraday
  js/physics.js            conduttori divisi in tessere con le immagini sotto il piano (equipotenziali per collocazione, matrice fattorizzata una volta, la sferetta come incognita a parte), gruppi isolati, a terra o collegati, carica sulla faccia esterna e su quella interna, generatore di Van de Graaff, scintilla, foglie, striscioline ed elettrometro
  js/rig.js                generatore con la cinghia e la cupola, asta di scarica con il filo di terra, elettroscopio a foglie sul piatto, gabbia di rete con le striscioline di carta velina, pozzo su colonna isolante (intero o in spaccato), elettrometro con il cavo, paletto di terra, sferetta di prova, segni + e −, frecce del campo
  js/ui.js, main.js        controlli, gabbia che si posa, percorsi della sferetta e dell'asta, sferetta da trascinare, schema delle cariche, grafici
labs/van-de-graaff/        il generatore di Van de Graaff
  js/physics.js            corrente della cinghia, dispersione con l'umidità, effetto corona sulla cupola (soglia di Peek) e sulla punta, cupola e sfera a terra con le cariche immagine, tensione di scarica e scintille, strisce di carta, piattini in volo
  js/rig.js                base con manopola, interruttore e spia, colonna di plexiglas con la cinghia fra i rulli e i due pettini, cupola intera o in spaccato, sfera di scarica con il filo di terra, strisce di carta velina, piattini di alluminio, punta e candela, bagliore della corona, scintilla, segni + e −, frecce del campo
  js/ui.js, main.js        controlli, schema della cinghia, della cupola e delle correnti, grafici della tensione, delle correnti e della tensione di scarica
labs/wimshurst/            la macchina di Wimshurst
  js/physics.js            24 settori per disco seguiti uno per uno, spazzole che caricano per induzione, pettini, terminali e bottiglie di Leida in serie, dispersione dei settori e dei terminali con l'umidità, effetto corona sulle sfere, sfere dello spinterometro con le cariche immagine, tensione di scarica e scintille
  js/rig.js                base di legno con i montanti, dischi di plexiglas con i settori di alluminio, pulegge con la cinghia dritta e quella incrociata, manovella, barre con le spazzole, colonne con i pettini, aste scorrevoli con le sfere e i manici di ebanite, bottiglie di Leida con la lamina che le collega, bagliore della corona, scintilla, segni + e −
  js/ui.js, main.js        controlli, schema dei dischi, dello spinterometro e delle correnti, grafici della tensione, della carica dei settori e della tensione di scarica
labs/ohm/                  le leggi di Ohm
  js/circuit.js            alimentatore CV/CC, amperometro e voltmetro con le resistenze interne (a monte e a valle), resistori che scaldano e bruciano, lampadina a filamento (bilancio σT⁴), LED (legge del diodo), fili R = ρL/S
  js/rig.js                alimentatore con i display, multimetri sul cavalletto, resistore assiale e LED presi con le pinze a coccodrillo, lampadina E10 nel portalampada sulla basetta con i morsetti, filo teso fra due isolatori su asta e banco a sei fili con la pinza che scorre e il metro, cavi con spine a banana, corrente, fumo
  js/ui.js, main.js
labs/circuiti/             resistenze in serie e in parallelo
  js/network.js            basetta da 830 punti (colonne e linee collegate), resistori da 1/4 W con tolleranza, codice dei colori e riscaldamento, ponticelli, metodo dei nodi (alimentatore CV/CC, amperometro e voltmetro veri), riduzione a serie e parallelo, ponte
  js/rig.js                alimentatore, multimetri sul cavalletto, piastra d'alluminio con i morsetti e i fili alle linee, basetta con i fori e le scritte, resistori a fasce e ponticelli già piegati infilati nei fori, mini coccodrilli del voltmetro sui reofori, cavi con spine a banana, corrente su cavi, componenti e lamine, fumo, segni del puntatore
  js/ui.js, main.js        controlli, montaggio con il puntatore, soluzione passo per passo, schema disegnato dal circuito, grafici delle tensioni e delle correnti e della caratteristica
labs/rc/                   il circuito RC
  js/circuit.js            basetta, pezzi e fori, resistori a fasce e condensatori elettrolitici con tolleranza e perdita, voltmetro e amperometro veri, passo esatto della carica e della scarica, τ dalla retta di ln |I|
  js/rig.js                alimentatore, multimetri, cronometro, piastra e basetta, deviatore a levetta ON-OFF-ON, resistore, condensatore con la guaina stampata, ponticelli, anelli di prova e mini pinze, cavi, corrente su cavi, pezzi e lamine
  js/ui.js, main.js        controlli, deviatore con il puntatore e con Spazio, onda quadra, i conti con i valori nominali, schema con il deviatore e le cariche, grafici nel tempo e del logaritmo
labs/corrente-alternata/   corrente continua e alternata
  js/circuit.js            generatore di funzioni (continua, sinusoide, onda quadra, triangolo, offset) con la sua resistenza d'uscita, lampadina con il filamento che si scalda e irraggia (inerzia termica, resistenza che cresce con T), due LED antiparalleli con il resistore, resistore a filo; multimetro a vero valore efficace (media e scarto filtrati), equipaggio mobile dell'amperometro (oscillatore smorzato)
  js/rig.js                generatore con il display e i tasti delle forme, oscilloscopio con lo schermo a reticolo, le manopole e i BNC, amperometro a zero centrale con la scala inclinata a due portate, multimetro sul cavalletto, basetta di legno con i morsetti e le lamine, lampadina E10, modulo con i LED rosso e verde, resistore di ceramica, sonda con l'uncino e la pinzetta di massa, cavi con spine a banana, corrente che va e viene
  js/ui.js, main.js        controlli, campioni ad anello e trigger dell'oscilloscopio, regolazione automatica, persistenza dell'occhio, rallentatore, schema con la corrente di questo istante, grafici di tensione, corrente, potenza e luce
labs/rlc/                  il circuito RLC
  js/circuit.js            bobine da scuola da 300, 600 e 1200 spire con la resistenza del filo, nucleo di ferro lamellare (induttanza ×3,6 e perdite), condensatori a film e pezzi con la loro tolleranza, resistori o lampadina con il filamento che si scalda; L di/dt + R i + q/C = e(t) con Runge–Kutta, multimetro a vero valore efficace su ogni pezzo, valori nominali per i conti
  js/rig.js                generatore di funzioni, oscilloscopio a due canali (tracce, XY, misure di frequenza e sfasamento), multimetro sul cavalletto, pannello con i quattro morsetti e le linguette, bobina con il rocchetto e il nucleo che entra e esce, condensatore MKT sul suo zoccolo, resistore di ceramica o portalampada, cavetti con spine impilabili, due sonde con la pinzetta di massa, corrente che va e viene
  js/ui.js, main.js        controlli, trigger e misure su un periodo intero, scansione automatica della frequenza, schema in serie con il diagramma dei fasori, grafici delle tensioni, curva di risonanza e fase con la teoria

Magnetismo
labs/campo-magnetico/      il campo magnetico
  js/field.js              magneti (cariche magnetiche sulle facce polari), filo (Biot–Savart per segmenti), spire (integrali ellittici), campo terrestre, griglia sulla lastra, linee di campo ugualmente spaziate (Jobard–Lefer) e linee nello spazio (Runge–Kutta)
  js/filings.js            la limatura: sparsa, poi a ogni colpo girata lungo il campo e messa in catene lungo le linee; i granelli si rizzano sopra i poli
  js/rig.js                lastra di plexiglas su piedini o su gambe, magneti di ferrite, filo, spira e solenoide con le basette, alimentatore da 20 A, bussole, linee di campo sulla lastra e nello spazio con le frecce, teslametro con la sonda di Hall
  js/ui.js, main.js
labs/ampere-faraday/       le esperienze di Ørsted, Ampère e Faraday
  js/physics.js            ago di Ørsted (campo del filo finito più quello terrestre, pendolo di torsione), altalena di Faraday fra i poli (F = I L × B, pendolo smorzato), strisce di Ampère (corde tese con la forza μ0 I1 I2 / 2πd, contatto)
  js/rig.js                bussola sul tavolino di plexiglas, filo con i morsetti scorrevoli sopra o sotto l'ago, righello, cerchi del campo; colonnine con i ganci, altalena d'ottone, magneti a U sul rialzo, goniometro; portale con le strisce di alluminio, mollette, ponticelli, righello, campo a metà altezza; alimentatore per correnti forti, cavi, frecce di I, B e F
  js/ui.js, main.js
labs/lorentz/              la forza di Lorentz
  js/physics.js            campo delle bobine di Helmholtz (spire con gli integrali ellittici), traiettoria degli elettroni col passo di Boris fino al vetro o al cannone, diametro letto sui segni, corrente per un dato diametro
  js/rig.js                bobine di rame con la carcassa e il piede, tubo a fascio filiforme sul supporto girevole con la scala dei gradi, cannone elettronico, scaletta dei segni fluorescenti, fascio luminoso, elettroni, telo nero, alimentatori, cavi, frecce di v, F e B
  js/ui.js, main.js        controlli, schema visto lungo il campo con la velocità e la forza, grafici del diametro e della corrente, del raggio e della tensione, di e/m
labs/faraday-neumann-lenz/ la legge di Faraday-Neumann-Lenz
  js/physics.js            flusso di un magnete cilindrico in una spira (mutue induttanze, integrali ellittici), flusso concatenato con la bobina, ago del galvanometro smorzato, alternatore (N B S cos θ), freno delle correnti parassite in un tubo a parete sottile, caduta con la velocità limite
  js/rig.js                guida con il righello, bobine da 300, 600 e 1200 spire, magnete sull'asta; giogo con i poli, bobina rotante con la manovella, anelli o commutatore con le spazzole; telaio con i tubi di rame, alluminio e plexiglas, piastrina di sgancio, fotocellule, cronometro; galvanometro a zero centrale, cavi, correnti indotte e poli
  js/ui.js, main.js        controlli, magnete trascinabile, schemi con il verso delle correnti, grafici di ε e del flusso nel tempo, del picco con la velocità e la frequenza, della discesa e della velocità nei tubi
labs/corrente-spostamento/ la corrente di spostamento
  js/physics.js            campo elettrico del condensatore con i bordi (Laplace a simmetria assiale, SOR su griglia graduata), capacità, linee del campo, frazione di corrente concatenata, B = μ0 I_c / 2πr, circuito RC a regime con sinusoide, quadra e triangolare, bobina esploratrice e amplificatore
  js/rig.js                armature a disco sulle colonnine di PTFE, cariche, binario con il carrello, righello e bobina; generatore fino a 2 MHz, resistenza di misura, amplificatore con il display, oscilloscopio, cavi coassiali; linee di E, cerchi di B, frecce della corrente di spostamento, superfici di Ampère piana e a sacco
  js/ui.js, main.js        controlli, schema in sezione con il bilancio della legge di Ampère-Maxwell, grafici nel tempo, di B(r) e della corrente concatenata, scansione del raggio, esperimenti guidati

Astronomia
labs/satelliti/            i satelliti
  js/physics.js            due corpi (Runge–Kutta 4 a passo variabile), elementi dell'orbita, urto con la superficie, fuga, giri, traiettoria prevista, punto sotto il satellite
  js/rig.js                globo con nuvole e atmosfera (Terra e Luna da immagini, Marte e Giove disegnati), montagna di Newton con il cannone, satellite, stazione a terra, vettori, scie, traccia a terra, settori delle aree uguali
  js/ui.js, main.js
  tex/                     immagini della Terra e della Luna (dagli esempi di three.js, licenza MIT; derivano da fotografie della NASA)
labs/sistema-solare/       il sistema solare
  js/solar.js              dati fisici (schede NASA), elementi orbitali (JPL, 1800–2050) e cometa di Halley; equazione di Keplero, posizioni e velocità a ogni data, fuochi, perieli
  js/textures.js           superfici disegnate: Sole, Mercurio, Venere, Marte, Giove, Saturno e anelli, Urano, Nettuno, Plutone, nucleo della cometa
  js/rig.js                Sole luminoso con alone e luce, pianeti con l'asse inclinato, code della cometa, stelle, orbite, settori, fili dai fuochi, vettori; scala lineare e logaritmica
  js/ui.js, main.js
  tex/                     immagine della Terra (dagli esempi di three.js, licenza MIT; deriva da fotografie della NASA)
labs/eclissi/              le eclissi
  js/ephem.js              Sole e Luna alla data (Meeus, Astronomical Algorithms), ΔT, tempo siderale, Terra schiacciata; ricerca delle eclissi, contatti, tipo, magnitudine, curva vista da un luogo
  js/textures.js           il Sole disegnato
  js/rig.js                Terra con nuvole e atmosfera, Luna, Sole lontano, stelle; ombra e penombra calcolate punto per punto nello shader; coni, orbita, linea della totalità; schema delle stagioni delle eclissi
  js/ui.js, main.js        controlli, elenco delle eclissi, cielo dal luogo scelto, grafici
  tex/                     immagini della Terra e della Luna (dagli esempi di three.js, licenza MIT; derivano da fotografie della NASA)

vendor/three/              three.js r187 (MIT), solo i moduli usati
vendor/fonts/              Fraunces, Geist, Geist Mono (SIL Open Font License)
```

## Aggiungere un laboratorio

Crea `labs/<nome>/index.html` con la stessa `importmap` verso `../../vendor/three/`, collega `../../shared/css/lab.css`, riusa i moduli di `shared/js/` e aggiungi una scheda in `index.html` dentro la sezione della sua branca (`<section class="branch" data-branch="…">`). I conteggi nei filtri si aggiornano da soli; per una branca nuova basta una sezione in più e un pulsante con lo stesso `data-f`.

Nei laboratori con qualcosa in moto ci sono anche:
- un pulsante `#pause` (tasto P) che ferma il tempo della simulazione, mentre la scena resta esplorabile;
- un interruttore «Contorno», spento all'avvio: a ogni fotogramma il laboratorio mette gli oggetti in moto in `stage.outlined` e il passaggio finale ne disegna il contorno;
- il grafico del riquadro, passato a `expandablePlot(canvas, { tools, redraw })` di `shared/js/plotview.js`, che si apre in grande.
