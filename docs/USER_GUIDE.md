# User guide

1. Install Python 3.12 and Node.js, unzip the project, and follow README.md.
2. Keep the preprocessing and training terminal open until each command completes; model training is expected to take a while on CPU.
3. Run the backend and frontend in separate terminals. The dashboard uses the historical UCI household observations.
4. Set the local tariff to estimate the hourly average cost. Currency formatting is EUR because the source household is in France; the tariff number is user-configurable.
5. Select Generate 24-hour forecast to invoke the persisted model. Forecast totals represent estimated energy for 24 one-hour intervals.
6. Export the processed hourly dataset with Export dataset.

If model results appear surprising, inspect the dataset period, metrics, train/test split and limitations. An unusual reading merits context; it is not a diagnosis.
