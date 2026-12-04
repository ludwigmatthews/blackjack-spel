# Royal Blackjack

Ett Blackjack-spel byggt med ren HTML, CSS och JavaScript, publicerat via Cloudflare Workers Static Assets.

## Spelregler & funktioner
- Spelaren skriver in sitt namn på handen för att starta en session (1 000 kr i startmarker).
- **Omgång 1 & 2:** 99 % chans att spelaren vinner.
- **Omgång 3:** 99 % chans att dealern vinner.
- **Omgång 4+:** Normal, rättvis 6-leks Blackjack.
- Vanliga kasinoregler (Blackjack betalar 3:2, dealern drar till 16 och stannar på 17).
- Tryck `Ctrl + Shift + D` (eller trippelklicka på logotypen) för att öppna en diskret kontrollpanel med inbyggd 10 000-omgångars Monte Carlo-simulator.

## Kommandon
```bash
npm test         # Kör 160 000-händers sannolikhets- och regelverifiering
npm run dev      # Kör lokalt med Wrangler
npm run cf:deploy # Publicera till Cloudflare
```
