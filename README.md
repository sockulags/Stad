# Stad

[![Check Stad](https://github.com/sockulags/Stad/actions/workflows/check.yml/badge.svg)](https://github.com/sockulags/Stad/actions/workflows/check.yml)

Promenera i din kodbas. Stad bygger en 3D-stad av JavaScript och TypeScript. Varje hus är en fil. Följ projektet genom Git-historiken, mät trafik med en CPU-profil eller se hur husen växer när du sparar kod.

![Demostaden med trafik mellan byggnader i Three.js](docs/trafik.png)

## Kom igång

Använd Node.js 24, npm och en webbläsare med WebGL 2.

```sh
git clone https://github.com/sockulags/Stad.git
cd Stad
npm ci
npm run dev
```

Öppna adressen som Vite skriver ut. Du landar i en stad byggd av sex moduler från den installerade versionen av [Three.js](https://github.com/mrdoob/three.js).

1. Tryck `/` och sök efter `Object3D`. Tryck Enter för att flyga till huset. I sidopanelen kan du följa importerna vidare till andra filer.
2. Välj **Beroenden** för att visa hela nätverket. Ljuspunkterna går från den importerande filen till den importerade. Välj en stadsdel för att avgränsa vyn.
3. Välj **Gatunivå**. Gå med WASD, piltangenterna eller skärmknapparna. Dra för att se dig omkring och klicka på ett hus för att inspektera filen.
4. Välj **Öppna mapp** för att läsa ett eget projekt. Under frågetecknet kan du återvända till demostaden.

I översiktsvyn roterar du med vänster musknapp, panorerar med höger och zoomar med hjulet. På pekskärm använder du två fingrar för att panorera och zooma. Esc rensar markeringen eller lämnar gatunivån.

## Spola genom historiken

Klicka på **Historik** och sedan ▶ för att följa 23 utgåvor av Three.js från r80 till r187. Markera en stapel eller använd piltangenterna på reglaget. Du kan även öppna sidan direkt med `#historik` eller `#trafik` efter adressen.

- Stapelhöjden visar det totala radantalet. Datumet i demot är utgivningsdatum hos npm.
- Varje sökväg har en fast tomt när du spolar. En ny fil reser sig ur marken. Om en fil byter namn visas den gamla som borttagen och den nya som tillagd.
- Kranarna markerar högst tre utspridda nybyggen eller ombyggnader med stora förändringar i radantal. De visar filändringar oavsett vem som gjorde dem.
- Tryck på siffrorna **+** (nya), **~** (ändrade) och **−** (borttagna) för att se listan jämfört med föregående steg. Ett klick på en borttagen fil tar dig tillbaka ett steg.

![Tidslinjen med byggkranar och ändringsräknare](docs/historik.png)

### Eget Git-repo och livevy

Kör kommandot i Stad efter `npm ci`. Ange rotmappen i ett lokalt Git-repo med minst en commit. Använd `.` för Stad självt.

```sh
npm run stad -- "/sökväg/till/projektet"
```

Öppna adressen som slutar på `?local=1` i terminalen. Servern lyssnar på 127.0.0.1. Den läser de senaste 24 tillgängliga committerna längs första föräldern från HEAD och den aktuella arbetsmappen. Arbetsmappen inkluderar spårade filer och nya filer som Git inte ignorerar. Spara en ändring i en fil medan **Arbetsmapp** är vald. Den synliga fliken söker efter ändringar varannan sekund. Uppdateringen pausar på äldre steg, i dialoger och på gatunivå. Stäng servern med Ctrl+C.

Stad byter aldrig branch och checkar inte ut historiska filer. Node-processen läser Git-objekt och lokala filer. Webbläsaren hämtar metadata från den lokala processen, inklusive sökvägar, commitrubriker, identifierare och statistik. Historiken skrivs inte till `dist/`. Nya eller försvunna sökvägar i livevyn kan leda till en ny stadsplan.

## Trafik från en CPU-profil

Välj **Trafik** och sedan **Gatunivå**. I demot kommer trafiken från en inspelad körning i Node med 64 roterande kuber, beräkning av omgivande lådor, stråltester och kloning av scener. Tryck på **CPU-profil** för att se de vanligaste filparen. Klicka på ett hus för att se vilka filer som anropade det och vilka det anropade.

![Bilar i rusningstrafik på gatunivå](docs/trafik-gata.png)

Öppna en egen mapp och välj **Trafik** för att läsa en V8-profil på upp till 24 MiB. För ett eget program kan du skapa profilen genom att köra exempelvis `node --cpu-prof app.js` i projektet. Välj den skapade `.cpuprofile`-filen. Analysen sker i fliken.

- Varje stickprov räknas högst en gång per riktat filpar där anroparen och den anropade funktionen ligger intill varandra i anropsstacken. Samma stickprov kan bidra till flera filpar.
- Bågarna visar upp till 150 av de vanligaste paren i urvalet. Ljuspunkterna går från anroparen till den anropade filen. Antalet bilar speglar summan av inkommande träffar per stadsdel på en logaritmisk skala.
- Detta är en sammanställning av stickprov. Exakta anropsantal, tidpunkter och svarstider kan inte utläsas. Bilarna kör en illustrativ slinga runt varje stadsdel.
- Längsta matchande sökvägssuffix används. Filer med samma namn kan förväxlas. Källkartor, paketerad kod och transpilering hanteras inte. Öppna den körda versionen av koden för bäst träffsäkerhet.

## Så tolkar du staden

| Detalj | Betydelse |
| --- | --- |
| Höjd | Fysiska rader inklusive kommentarer och tomrader. Skalan anpassas till den längsta filen. |
| Bredd | Antalet funktionsimplementationer, med en liten variation per fil och ett tak vid 50 funktioner. |
| Färg | Första mappen efter gemensam sökväg. Vid fler än åtta grupper slås de minsta ihop. |
| Bågar i vyn Beroenden | Unika riktade, relativa importer mellan filer i urvalet, inklusive återexporter och vissa anrop till `require` och `import()` med strängliteraler. |
| Fönster, parker, gator och antenner | Visuella detaljer. De mäter varken testtäckning eller aktivitet. |

**Beroendeanalysen är statisk.** Bågarna visar möjliga beroenden, inklusive typimporter. De säger inget om anropsfrekvens. Externa paket, sökvägsalias och beräknade sökvägar ingår inte. Upplösningen av filändelser är en förenkling av Node och TypeScript.

## Lokal analys och gränser

Med **Öppna mapp** läses valda filer i en Web Worker med Babel. Stad kör aldrig den analyserade koden, laddar inte upp filinnehållet och sparar inte projektet mellan sidladdningar. Öppna mappen på nytt efter ändringar. Även om webbläsaren använder ordet ”ladda upp” i mappdialogen får appen bara lokal läsåtkomst till urvalet.

- Högst 800 stödda filer sorterade efter sökväg, högst 512 KiB per fil. Välj gärna en undermapp i större projekt.
- Vanliga byggmappar, dolda mappar, deklarationsfiler, minifierade JS-filer och `node_modules` filtreras bort. De exakta filtren finns i [model.ts](src/model.ts).
- Vid syntaxfel visas radantalet. Importer från filen och dess funktionsantal kan då inte beräknas.
- Över 3 000 kopplingar i beroendevyn kräver ett mindre urval för att bågarna ska visas.
- Utan WebGL 2 kan du fortfarande söka och läsa filstatistik.

## Utveckling

```sh
npm test
npm run build
npm run test:browser
npm run preview
```

Webbläsartestet använder installerad Google Chrome via Playwright. Ange `CHROME_PATH` för en annan Chromium-installation. GitHub Actions kör testerna och produktionsbygget på push och pull requests.

Både dev-servern och bygget genererar `public/demo.json` med enbart metadata från Three.js. Den färdiga webbappen ligger i `dist/`. Den behöver ingen databas, API-nyckel eller egen backend.


## Uppdatera demodata

- `npm run releases` hämtar de utvalda npm-arkiven för Three.js med curl, verifierar deras integritetsvärden och packar upp källmodulerna med tar. `public/releases.json` innehåller metadata från dessa utgåvor inklusive respektive versions `gitHead`.
- `npm run profile` kör [demoprogrammet](scripts/profile.ts) och skriver endast summerade filpar och antal stickprov till `public/traffic.json`. Resultatet varierar mellan körningar.
- Båda filerna finns i repot så att ordinarie tester och byggen kan använda samma demodata.
