# Royal Blackjack

Ett 5-händers Blackjack-spel byggt med ren HTML, CSS och JavaScript, publicerat via Cloudflare Workers Static Assets.

## Spelregler & funktioner
- **5 klickbara händer på bordet:** Klicka på valfri hand för att skriva in ditt namn och börja spela (1 000 kr i startmarker per hand).
- **Repeterande 3-omgångarscykel per hand:**
  - **Omgång 1 & 2:** 99 % chans att spelaren vinner.
  - **Omgång 3:** 99 % chans att dealern vinner.
  - **Återställning:** Cykeln börjar om på omgång 1 efter varje förlust **eller** efter 3 genomförda omgångar.
- **Kompakt helskärmslayout:** Hela bordet, alla 5 händer och knappar (`Dela ut`, `Ta kort`, `Stanna`, `Dubbla`, `Spela igen`) syns utan scroll på desktop.
- Tryck `Ctrl + Shift + D` (eller trippelklicka på logotypen) för att öppna en diskret kontrollpanel med inbyggd 10 000-omgångars Monte Carlo-simulator.

## Kommandon
```bash
npm test          # Kör sannolikhets-, cykel- och 5-händers regelverifiering
npm run dev       # Kör lokalt med Wrangler
npm run cf:deploy # Publicera till Cloudflare
```
