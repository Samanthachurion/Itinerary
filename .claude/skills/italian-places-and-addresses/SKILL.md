---
name: italian-places-and-addresses
description: "Handle Italian place names, cities, provinces and address formats correctly in the Italy Itinerary app."
---
# Italian places and addresses

- Many places have an Italian and an English name: Roma/Rome, Firenze/Florence, Venezia/Venice,
  Napoli/Naples, Milano/Milan, Torino/Turin; Colosseo/Colosseum, Fontana di Trevi/Trevi Fountain,
  Bocca della Verità/Mouth of Truth, Torre di Pisa/Leaning Tower of Pisa.
- Google may return either language depending on `language`/`region`; OpenStreetMap usually returns Italian.
  Group by one form so a city doesn't appear twice.
- Address format: `Via/Piazza/Viale Name Number, Postcode City Province-code`, e.g.
  `Piazza del Colosseo, 1, 00184 Roma RM`. Postcodes are 5 digits (Rome 001xx, Florence 501xx, Venice 301xx).
- Administrative levels: region (Veneto) > province (Belluno, code BL) > comune (Sedico) > frazione.
  A small town's stop may only resolve to the comune or province.
- Venice addresses use sestiere + number (`San Marco 1`), not streets: search by place name.
- Vatican City is a separate country (VA) but trips treat St Peter's as Rome. Allow VA or group
  it with Roma.
- Accents and apostrophes matter for display but not for matching: Sant'Andrea, Campo de' Fiori, Gesù.
