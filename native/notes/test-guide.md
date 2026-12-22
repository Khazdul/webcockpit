# Kort provtur

Start: `native/app/target/release/mumecockpit` (från repots rot).
Appen har egna filer i `~/.config/mumecockpit` och rör varken webbklienten
eller ditt konto. Egen profil: lägg den som `profiles/<namn>.tin` där och
skriv `#profile <namn>`.

1. Logga in och spela en stund. Känns text och svar direkta?
2. Bläddra med PageUp, dra i delningslinjen, markera text och klistra in.
3. `#script enable keymanager`, spara en nyckel, använd TV och scry.
4. Hovra över en panel: `↗` flyttar den till ett eget fönster, `↙` tillbaka.
5. Dra och zooma kartan. Vila musen på ett rum i tre sekunder.
6. Stäng fönstret medan du är inne: appen ska fråga först.

Säg vad som stör. Det som medvetet saknas står i `brainstorm.md`, punkt 4.

## Kontot

Start: `native/app/target/release/mumecockpit --cloud https://mumecockpit.com`

1. Vid MUME:s namnfråga: `#login <kontonamn>`, Enter. Vänta på raden
   `Password for ...` och skriv först då lösenordet.
2. Appen startar om sig själv, hämtar kontot och laddar din profil.
3. `#sync` visar läget. `#profile` listar profilerna.
4. Starta med samma `--cloud` varje gång, annars hämtas inget nytt.

Profiler, Comm, timers, skriptdata (nycklar m.m.), sparade spelpass och appens egna inställningar skrivs till kontot,
inget annat. Före dagens första ändring sparas
kontot i `~/.config/mumecockpit/backup/`. `--cloud-write none` stänger av
skrivningen.

## Spelpass

`#runs` listar de senaste, `#runs save` sparar det senaste (`#runs save 2 4`:
nummer 2 i listan med fyra stjärnor). Osparade försvinner efter 14 dagar.
