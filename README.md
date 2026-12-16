# Stad

[![Check Stad](https://github.com/sockulags/Stad/actions/workflows/check.yml/badge.svg)](https://github.com/sockulags/Stad/actions/workflows/check.yml)

Promenera i din kodbas. Stad läser JavaScript och TypeScript i webbläsaren och bygger en 3D-stad där varje hus är en fil.

![Demostaden med sex färgkodade stadsdelar ur Three.js](docs/stad.png)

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

![Gatunivå mellan animation och loaders](docs/gatuniva.png)

## Så tolkar du staden

| Detalj | Betydelse |
| --- | --- |
| Höjd | Fysiska rader inklusive kommentarer och tomrader. Skalan anpassas till den längsta filen. |
| Bredd | Antalet funktionsimplementationer, med en liten variation per fil och ett tak vid 50 funktioner. |
| Färg | Första mappen efter gemensam sökväg. Vid fler än åtta grupper slås de minsta ihop. |
| Bågar | Unika riktade, relativa importer mellan filer i urvalet, inklusive återexporter och vissa anrop till `require` och `import()` med strängliteraler. |
| Fönster, parker, gator och antenner | Visuella detaljer. De mäter varken testtäckning eller aktivitet. |

**Analysen är statisk.** Bågarna visar möjliga beroenden, inklusive typimporter. De säger inget om anropsfrekvens. Externa paket, sökvägsalias och beräknade sökvägar ingår inte. Upplösningen av filändelser är en förenkling av Node och TypeScript.

## Lokal analys och gränser

Valda filer läses i en Web Worker med Babel. Stad kör aldrig den analyserade koden, laddar inte upp filinnehållet och sparar inte projektet mellan sidladdningar. Öppna mappen på nytt efter ändringar. Även om webbläsaren använder ordet ”ladda upp” i mappdialogen får appen bara lokal läsåtkomst till urvalet.

- Högst 800 stödda filer sorterade efter sökväg, högst 512 KiB per fil. Välj gärna en undermapp i större projekt.
- Vanliga byggmappar, dolda mappar, deklarationsfiler, minifierade JS-filer och `node_modules` filtreras bort. De exakta filtren finns i [model.ts](src/model.ts).
- Vid syntaxfel visas radantalet. Importer från filen och dess funktionsantal kan då inte beräknas.
- Över 3 000 kopplingar i en vy kräver ett mindre urval för att bågarna ska visas.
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
