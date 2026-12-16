# Receipt Place

A mobile web app that reads an address from a receipt photo, identifies the place, and opens it in Google Maps.

It keeps suite and apartment numbers on the map pin, shows a front-facing street photo of the address, and treats a home named for more than one person as a shared household at that address.

## Run locally

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:3000`.

## Place data

Live business records and Google Street View use `GOOGLE_MAPS_API_KEY` when that value is set. Without it, the app confirms US street addresses with the US Census geocoder, uses nearby public place names when available, shows a front-facing KartaView street photo when coverage exists, and uses labeled sample place data for the built-in sample receipts.

Receipt photos stay on the phone. The lookup sends the extracted address text, not the image.
