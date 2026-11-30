# Staywise

Hotel demand forecasting website.

- **Frontend** (this folder): `index.html`, `styles.css`, `script.js`. Host it on GitHub Pages.
- **Backend** (`staywise-backend`): `app.py`, `requirements.txt`. Host it on a Python service such as Render.

Set `API_URL` at the top of `script.js` to your backend address.

## How the forecast works
The backend adds up your data by month and fits a Holt-Winters model (trend plus yearly seasonality). It needs at least 24 months of history. With 30 or more months it hides the last 6, forecasts them, and reports its error next to a simple "same month last year" method. The range shown is an approximate 80% range. Events you add are used as adjustments: a month’s forecast is multiplied by (1 + the percentages for that month’s events). The percentages come from your assumptions on the Events page, or from your data when at least 3 past months with events at that impact level exist. The total event effect for one month is capped at plus or minus 50%. Learned percentages are approximate, because the model may already have absorbed part of any event that repeats every year. The accuracy test covers the model without event adjustments.

## Board types
If you choose a board type column (for example BB, HB, FB), the backend also forecasts each board type across all rooms combined. Months with no rows count as zero. Board types with small or very uneven volumes are flagged as rough, and those with almost no room nights are skipped with a message.

## Privacy
The file is sent to your backend when you click Run forecast. It is processed in memory and not saved by the app. Remove guest names and personal details first.
