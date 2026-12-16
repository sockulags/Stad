# Stad

[![Check Stad](https://github.com/sockulags/Stad/actions/workflows/check.yml/badge.svg)](https://github.com/sockulags/Stad/actions/workflows/check.yml)

Promenera i din kodbas. Varje repo blir en ö, varje mapp en stadsdel och varje fil ett hus. Följ projektet genom Git-historiken, mät trafik med en CPU-profil eller möt en kollega på gatunivå.

![Miljonstad med en miljon rader bredvid Stad och sex exempelprojekt](docs/skargard.png)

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

## Skärgård och GitHub

Tryck på kompassen eller öppna sidan med `#skargard`. Där finns en ö byggd av Stad självt samt sex exempelöar. Kajen har exempel på testtäckning, bygglov och agentjobb. Dra för att rotera, zooma med hjulet eller två fingrar och byt mellan dag och natt med månen. **Alla öar** söker på namn, språk och paket.

Varje ö är ett repo. Från 1 000 analyserade rader ger tio gånger fler rader tio gånger större landyta. Mindre projekt får en minsta yta så att de går att välja. Alla analyserade filer bidrar till stadens silhuett, grupperade i högst 290 kvarter per ö. Tryck på ön och välj **Flyg till staden** för att se enskilda filer.

Välj **+ Miljonstad** eller öppna sidan med `#miljon` för att jämföra dina öar med ett exempel på 5 000 filer och en miljon rader. Av dem ligger 300 000 rader i testfiler. Klicka på **Med tester** för att se hur öarna krymper när testfilerna försvinner. Kvarter där testkod dominerar är orange. Stad uppskattar andelen testkod utifrån namn som `tests/`, `App.Tests/`, `user.spec.ts` och `auth_test.go`. Tester som delar fil med annan kod kan inte särskiljas. Testtäckning mäts separat med LCOV.

Använd **Öppna mapp** och tryck sedan på kompassen för att lägga en lokal kodbas på kartan. Öppna fler mappar med olika namn för att jämföra dem i samma flik.

Grannöar med gemensamma paket har broar. På ön listas även avlägsna projekt med samma paket. En kran betyder push de senaste 14 dagarna. Mer skog betyder minst ett halvårs vila.

### Din egen karta

Använd [GitHub CLI](https://cli.github.com/) på datorn. GitHub-inloggningen sker i CLI. GitHub-nycklar ska aldrig skrivas in på webbsidan.

~~~sh
gh auth login
npm run stad -- .
~~~

Välj **Skärgård → GitHub → Visa mina repon** och tryck på ett namn. Varje val lägger till en ö från ditt konto, även från privata repon som inloggningen har åtkomst till. För ett portabelt urval kan du i stället köra följande.

~~~sh
npm run atlas -- app api --activity
~~~

Ersätt `app api` med dina reponamn. Utelämna namnen för alla repon som ägs av kontot. `--login` kan användas för att logga in innan export. `--activity` läser även de senaste fem uppdaterade pull requests med högst 100 filer per förslag och fem Actions-körningar per projekt, när behörigheterna medger det. Stora konton kan behöva delas upp på grund av GitHubs API-gränser.

Kartan sparas som `<användarnamn>.stad` i hemmappen. Ange miljövariabeln `STAD_OUTPUT` för en annan sökväg. En befintlig fil skrivs aldrig över. På mobilen sparar du filen i Filer och väljer **Skärgård → Öppna karta**. Kartan är en ögonblicksbild och finns i fliken tills sidan laddas om. Importen stöder upp till 1 000 repon, 25 MiB komprimerat och 80 MiB uppackat.

**Hantera filen som privat.** Den är komprimerad och okrypterad. Den innehåller bland annat projektnamn, sökvägar, funktionsnamn, statistik och beroenden. Med aktivitet kan även aktörsnamn, filnamn och PR-rubriker följa med. Arkiven behandlas i minnet. Källfiler och GitHub-token behövs inte för att öppna kartan.

## Analys och bygglov

- Välj ett hus och öppna **Funktioner och metoder**. Klicka på en funktion för att markera startraden som ett gult våningsplan. Sökningen med `/` hittar även funktionsnamn.
- **Analys** visar uppskattad cyklomatisk komplexitet, importcykler, filer utan kända importörer och uppmätt radtäckning. Komplexitet räknas som ett plus antalet vägval. Filvärdet gäller hela filen, inklusive dess funktioner. En importcykel eller filkomplexitet på minst 30 ger rost på fasaden. Startfiler och tester kan sakna importörer även om de används.
- Ladda en `lcov.info` med **Läs in lcov.info** eller inkludera den i mappen. Andelen tända fönster motsvarar ungefär andelen körda rader med en DA-post. Täckningen visas i siffror i filvyn. Utan mätning är fönstren dekorativa.
- **Bygglov** läser JSON med `events` från en Factory-tråd, PR-data, Actions-körningar eller en lista med uppgifter enligt exemplet nedan. Färgade bilar och kranar visar pågående arbete. Gula markörer visar öppna förslag, gröna visar sammanslagna förslag och röda markerar fel. Ett jobb utan matchande sökväg finns i listan. Högst 60 arbetsplatser och fem kranar visas samtidigt.

~~~json
[
  { "actor": "Nova", "state": "work", "title": "Motor", "paths": ["src/main.ts"] },
  { "actor": "CI", "state": "failed", "title": "Enhetstest", "paths": ["src/scene.ts"] }
]
~~~

För att följa en tråd, sätt `STAD_FACTORY_URL` till den fullständiga, betrodda GET-adressen för tråden med `events` och ange vid behov `STAD_FACTORY_TOKEN` som miljövariabel för Bearer-autentisering. Kör `npm run stad -- /sökväg/till/projektet` och välj arbetsmappen. Servern hämtar tråden var sjunde sekund när fliken är synlig. En skrivuppgift ger en bil. Ändrade filer och radantal blir kända när agenten rapporterar dem. Meddelandetext skickas aldrig till webbläsaren.

## Gå tillsammans

Öppna **Möte** i två flikar i samma webbläsarprofil, välj ett namn i varje och anslut. Gå till **Gatunivå** för att synas i den andres stad. Öppna mötet igen för att chatta eller lämna.

Kör `npm run room` för flera enheter på ett betrott lokalt nätverk. Öppna samma utskrivna nätverkslänk på enheterna. Alla laddar själva samma karta och väljer samma projekt. Servern delar enbart visningsnamn, position, riktning, ett kort kontrollvärde för kartan och chatten. Den använder HTTP utan kryptering och en slumpad rumsnyckel i länken. Alla med länken och tillgång till nätverket kan ansluta. Undvik känslig information. Servern behåller högst 50 meddelanden i minnet och rensar när rummet är tomt. Stoppa den med Ctrl+C.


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
| Bågar i vyn Beroenden | Unika riktade beroenden mellan filer i urvalet, inklusive återexporter och vissa anrop till `require` och `import()` med strängliteraler. |
| Fasader och tak | TypeScript har glasfasader, C# har pelare, Python takträdgårdar, Rust betong, JavaScript starka färger och SQL silor. |

**Beroendeanalysen är statisk.** Bågarna visar möjliga beroenden, inklusive typimporter. De säger inget om anropsfrekvens. Relativa importer, enkla `paths`-alias och namngivna paket i monorepon matchas mot filer i urvalet. Upplösningen förenklar Node och TypeScript. Dynamiskt beräknade sökvägar och alla varianter av `extends` eller villkorliga exporter stöds inte.

JS, TS, JSX, TSX och skript i Vue och Svelte analyseras med Babel. C#, Python, Rust, Go, Java och SQL läses med enklare språkspecifika regler. Resultaten för namn, importer och komplexitet är uppskattningar. Exempelvis kan en C#-import kopplas till samtliga filer i samma namnrymd.

## Lokal analys och gränser

Med **Öppna mapp** läses valda filer i en Web Worker. Stad kör aldrig den analyserade koden, laddar inte upp filinnehållet och sparar inte projektet mellan sidladdningar. Öppna mappen på nytt efter ändringar. Även om webbläsaren använder ordet ”ladda upp” i mappdialogen får appen bara lokal läsåtkomst till urvalet.

För att arbeta helt utan nätverk kan du bygga en fristående HTML-fil med `npm run offline` efter `npm ci`. Öppna `out/Stad.html` i Chrome eller Edge och välj **Öppna mapp**. Filen innehåller analysverktyget, demodata och typsnitt. Webbläsarens säkerhetspolicy i filen blockerar nätverksanrop. Serverfunktioner som GitHub-anslutning och möten är avstängda.

- Mappval och GitHub-arkiv stöder upp till 25 000 källfiler, 2 MiB per fil och 256 MiB totalt per projekt. Större projekt kan öppnas en undermapp i taget.
- Git-historik och livevy via `npm run stad` läser högst 800 filer på upp till 512 KiB vardera per version.
- Analysen sparar högst 256 matchande importmål per fil. Stad visar en varning om gränsen nås.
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

Både dev-servern och bygget genererar `public/demo.json` och `public/stad.json` med metadata från Three.js och Stad. Den färdiga webbappen ligger i `dist/`. Den behöver ingen databas, API-nyckel eller egen backend.


## Uppdatera demodata

- `npm run releases` hämtar de utvalda npm-arkiven för Three.js med curl, verifierar deras integritetsvärden och packar upp källmodulerna med tar. `public/releases.json` innehåller metadata från dessa utgåvor inklusive respektive versions `gitHead`.
- `npm run profile` kör [demoprogrammet](scripts/profile.ts) och skriver endast summerade filpar och antal stickprov till `public/traffic.json`. Resultatet varierar mellan körningar.
- Båda filerna finns i repot så att ordinarie tester och byggen kan använda samma demodata.
