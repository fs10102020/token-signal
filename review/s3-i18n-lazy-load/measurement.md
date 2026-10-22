| file | raw | gzip | gzip -9 | brotli |
| --- | ---: | ---: | ---: | ---: |
| app-core.js | 3.6 KB | 1.6 KB | 1.6 KB | 1.4 KB |
| app.js | 158.6 KB | 49.1 KB | 48.6 KB | 41.3 KB |
| chart.js | 6.5 KB | 2.8 KB | 2.8 KB | 2.5 KB |
| i18n.js | 701.8 KB | 180.6 KB | 178.9 KB | 124.5 KB |
| index.html | 32.9 KB | 8.4 KB | 8.3 KB | 6.8 KB |
| model.js | 34.0 KB | 10.8 KB | 10.7 KB | 9.6 KB |
| providers.js | 1.4 KB | 0.6 KB | 0.6 KB | 0.5 KB |
| styles.css | 71.0 KB | 15.3 KB | 15.2 KB | 13.1 KB |
| views.js | 5.1 KB | 1.7 KB | 1.7 KB | 1.5 KB |
| **total** | **1014.9 KB** | **270.9 KB** | **268.4 KB** | **201.1 KB** |

i18n.js is 701.8 KB raw (69.2% of first-load code), 180.6 KB gzip (66.7%), 124.5 KB brotli (61.9%).
Core (everything outside the twelve dictionary blocks) is 7.0 KB raw / 2.8 KB gzip; the en dictionary is 45.0 KB raw / 13.7 KB gzip.
Shipping core+en only would be 52.0 KB raw / 16.5 KB gzip / 14.0 KB brotli, a saving of 649.8 KB raw / 164.1 KB gzip / 110.5 KB brotli.

| locale | keys | raw | gzip | brotli | first visit core+en+locale (gzip) |
| --- | ---: | ---: | ---: | ---: | ---: |
| en | 669 | 45.0 KB | 13.7 KB | 11.6 KB | 16.5 KB |
| zh-CN | 669 | 42.3 KB | 14.2 KB | 11.7 KB | 30.8 KB |
| es | 669 | 50.5 KB | 14.7 KB | 12.8 KB | 31.2 KB |
| hi | 669 | 81.8 KB | 15.9 KB | 13.4 KB | 32.5 KB |
| ar | 669 | 60.9 KB | 15.7 KB | 13.3 KB | 32.2 KB |
| bn | 669 | 80.8 KB | 15.4 KB | 13.3 KB | 32.0 KB |
| pt-BR | 669 | 48.9 KB | 14.6 KB | 12.9 KB | 31.1 KB |
| ru | 684 | 68.8 KB | 17.1 KB | 14.4 KB | 33.6 KB |
| ur | 669 | 62.7 KB | 15.3 KB | 13.1 KB | 31.9 KB |
| id | 669 | 46.7 KB | 13.6 KB | 12.1 KB | 30.2 KB |
| de | 669 | 48.6 KB | 14.8 KB | 13.2 KB | 31.4 KB |
| ja | 669 | 57.8 KB | 15.4 KB | 13.2 KB | 31.9 KB |
