# Changelog

All notable changes to this project will be documented in this file. See [standard-version](https://github.com/conventional-changelog/standard-version) for commit guidelines.

### [0.5.100](https://github.com/ecomclub/app-ses/compare/v0.5.99...v0.5.100) (2026-12-07)


### Features

* default the SNS feedback topic to the app's own AWS account ([df84c83](https://github.com/ecomclub/app-ses/commit/df84c833d3613eec6404bf03846d5ba5a9ea3466))
* show recent SNS outcomes at /aws-sns/status ([a3aac72](https://github.com/ecomclub/app-ses/commit/a3aac729eb06fefc52eb25295834e3629f4b70e1))

### [0.5.99](https://github.com/ecomclub/app-ses/compare/v0.5.98...v0.5.99) (2026-12-07)


### Features

* limit e-mails per store per 10 minutes ([8edc346](https://github.com/ecomclub/app-ses/commit/8edc34663bbe90fb1169ff87e34a66dc826f300d))
* tag every message with store and order identifiers ([3dbea64](https://github.com/ecomclub/app-ses/commit/3dbea64f0870ce10a6d48e6b7a5041dbc1ad792e))
* validate recipient syntax, placeholder domains and MX ([655d8d6](https://github.com/ecomclub/app-ses/commit/655d8d69553b262bb5a86f527eaf2efe165fd26c))


### Bug Fixes

* accept domains without MX that have an A or AAAA record ([9aa6435](https://github.com/ecomclub/app-ses/commit/9aa64355e177fa4967a10946d62f2af5ecb5ee1b))
* apply the per-store limit only to the first e-mail of an order ([a58cd6d](https://github.com/ecomclub/app-ses/commit/a58cd6d5c5ec4f2fda4aa8168f1a48e440c08543))
* classify SES errors and stop retrying non-retryable ones ([84fb0a1](https://github.com/ecomclub/app-ses/commit/84fb0a18e010361803b021a12c887a4dc21ab8c5))
* fail instead of hanging when SQLite cannot open the database ([a022966](https://github.com/ecomclub/app-ses/commit/a02296659d91d3a319655d9d58541731e97618d8))
* stop e-mails for unauthorized, voided and refused payments ([5123c24](https://github.com/ecomclub/app-ses/commit/5123c246976fad7224460661dd3d662ae81b9782))
* store SNS bounce feedback and skip suppressed recipients ([d4381f6](https://github.com/ecomclub/app-ses/commit/d4381f66c1bdec73955a434d1688a818980bd077))
* suspend abandoned cart e-mails by default and stop the resend loop ([0a15479](https://github.com/ecomclub/app-ses/commit/0a1547947773a977c087d3e614bb5142fe471eec))

### [0.5.98](https://github.com/ecomclub/app-ses/compare/v0.5.97...v0.5.98) (2026-07-26)


### Bug Fixes

* hold the per-order lock until the notification attempt finishes ([efd0a0a](https://github.com/ecomclub/app-ses/commit/efd0a0a4b80d511308c671865c7041e020bcd53b))

### [0.5.97](https://github.com/ecomclub/app-ses/compare/v0.5.96...v0.5.97) (2026-07-25)


### Bug Fixes

* avoid resending notification e-mail on customer_notified retry ([e812fd8](https://github.com/ecomclub/app-ses/commit/e812fd889a1e336b4ec7eff1bf69ca3ef0ba0c61))

### [0.5.96](https://github.com/ecomclub/app-ses/compare/v0.5.95...v0.5.96) (2024-09-18)

### [0.5.95](https://github.com/ecomclub/app-ses/compare/v0.5.94...v0.5.95) (2024-03-23)


### Bug Fixes

* **deps:** bump `@ecomplus/transactional-mails` to v1.11.9 ([1473b33](https://github.com/ecomclub/app-ses/commit/1473b331c65b57eb38cc24da1f82227d39ebb7d6))

### [0.5.94](https://github.com/ecomclub/app-ses/compare/v0.5.93...v0.5.94) (2023-11-15)

### [0.5.93](https://github.com/ecomclub/app-ses/compare/v0.5.92...v0.5.93) (2023-06-15)

### [0.5.92](https://github.com/ecomclub/app-ses/compare/v0.5.91...v0.5.92) (2023-03-18)

### [0.5.91](https://github.com/ecomclub/app-ses/compare/v0.5.90...v0.5.91) (2023-03-18)

### [0.5.90](https://github.com/ecomclub/app-ses/compare/v0.5.89...v0.5.90) (2023-03-18)

### [0.5.89](https://github.com/ecomclub/app-ses/compare/v0.5.88...v0.5.89) (2023-03-18)

### [0.5.88](https://github.com/ecomclub/app-ses/compare/v0.5.87...v0.5.88) (2023-03-18)

### [0.5.87](https://github.com/ecomclub/app-ses/compare/v0.5.86...v0.5.87) (2023-03-18)

### [0.5.86](https://github.com/ecomclub/app-ses/compare/v0.5.85...v0.5.86) (2023-03-18)

### [0.5.85](https://github.com/ecomclub/app-ses/compare/v0.5.84...v0.5.85) (2023-03-18)

### [0.5.84](https://github.com/ecomclub/app-ses/compare/v0.5.83...v0.5.84) (2023-03-18)

### [0.5.83](https://github.com/ecomclub/app-ses/compare/v0.5.82...v0.5.83) (2023-03-18)

### [0.5.82](https://github.com/ecomclub/app-ses/compare/v0.5.81...v0.5.82) (2023-03-18)

### [0.5.81](https://github.com/ecomclub/app-ses/compare/v0.5.80...v0.5.81) (2023-03-18)

### [0.5.80](https://github.com/ecomclub/app-ses/compare/v0.5.79...v0.5.80) (2023-03-18)

### [0.5.79](https://github.com/ecomclub/app-ses/compare/v0.5.78...v0.5.79) (2023-03-18)

### [0.5.78](https://github.com/ecomclub/app-ses/compare/v0.5.77...v0.5.78) (2023-03-18)

### [0.5.77](https://github.com/ecomclub/app-ses/compare/v0.5.76...v0.5.77) (2023-03-18)

### [0.5.76](https://github.com/ecomclub/app-ses/compare/v0.5.75...v0.5.76) (2023-03-18)

### [0.5.75](https://github.com/ecomclub/app-ses/compare/v0.5.74...v0.5.75) (2023-03-17)

### [0.5.74](https://github.com/ecomclub/app-ses/compare/v0.5.73...v0.5.74) (2023-03-17)

### [0.5.73](https://github.com/ecomclub/app-ses/compare/v0.5.72...v0.5.73) (2023-03-17)

### [0.5.72](https://github.com/ecomclub/app-ses/compare/v0.5.71...v0.5.72) (2023-03-17)

### [0.5.71](https://github.com/ecomclub/app-ses/compare/v0.5.70...v0.5.71) (2023-03-17)

### [0.5.70](https://github.com/ecomclub/app-ses/compare/v0.5.69...v0.5.70) (2023-03-17)

### [0.5.69](https://github.com/ecomclub/app-ses/compare/v0.5.68...v0.5.69) (2023-03-15)

### [0.5.68](https://github.com/ecomclub/app-ses/compare/v0.5.67...v0.5.68) (2022-12-09)


### Bug Fixes

* **carts-abandoned:** handle no auth error on proper catch ([b51aeba](https://github.com/ecomclub/app-ses/commit/b51aeba64d5c95d2b11beac2cfee14c112abcce6))

### [0.5.67](https://github.com/ecomclub/app-ses/compare/v0.5.66...v0.5.67) (2022-12-09)


### Bug Fixes

* update values to delete cart on notification ok ([e9922a8](https://github.com/ecomclub/app-ses/commit/e9922a8803a7430562e3aa5853c855be75d6ca8d))

### [0.5.66](https://github.com/ecomclub/app-ses/compare/v0.5.65...v0.5.66) (2022-12-09)


### Bug Fixes

* delete all carts of customer after a cart completed (order) ([b62e741](https://github.com/ecomclub/app-ses/commit/b62e741f089fb1ec80705940414e0e4fc1744455))
* remove all abandoned carts by customer id after success email send ([be3bfa1](https://github.com/ecomclub/app-ses/commit/be3bfa1b046f292b7e869f5e3a3ed9c2aa5779ce))

### [0.5.65](https://github.com/ecomclub/app-ses/compare/v0.5.64...v0.5.65) (2022-12-09)


### Bug Fixes

* **carts-abandoned:** correcting variable names ([b2a9b3c](https://github.com/ecomclub/app-ses/commit/b2a9b3c89b16f8063ca55199bb48a2df64cde23b))
* **carts-abandoned:** delete all carts if the store does not have auth ([df69b16](https://github.com/ecomclub/app-ses/commit/df69b163a92b7dad5d7eee34db5e1d8922b2fdc2))
* **carts-abandoned:** delete cart not found or with app without auth ([840583c](https://github.com/ecomclub/app-ses/commit/840583c35031b4a5976ac2c4967aa44c268e3807))
* **carts-abandoned:** fix delayed emails not sending and bottlenecks ([e796067](https://github.com/ecomclub/app-ses/commit/e79606782e673ce6b7865821c3d34c41d9ae6f61))
* **carts-abandoned:** fix is_abandoned_after_days variable as optional ([74253af](https://github.com/ecomclub/app-ses/commit/74253afd84766136688aae2c546683ec6366a819))

### [0.5.64](https://github.com/ecomclub/app-ses/compare/v0.5.63...v0.5.64) (2022-12-08)


### Bug Fixes

* **carts:** remove email submission validation for testing and logs ([bc7a653](https://github.com/ecomclub/app-ses/commit/bc7a65342df918ed59d12ea2aa00d888cef446ef))

### [0.5.63](https://github.com/ecomclub/app-ses/compare/v0.5.62...v0.5.63) (2022-12-08)


### Bug Fixes

* **cart-abandoned:** fix query to delete cart after email ([40edede](https://github.com/ecomclub/app-ses/commit/40edede40432fcadde40e63bd62f305cba78f41d))

### [0.5.62](https://github.com/ecomclub/app-ses/compare/v0.5.61...v0.5.62) (2022-12-08)


### Bug Fixes

* **cart-abandoned:** fix query to delete cart after email ([32ed464](https://github.com/ecomclub/app-ses/commit/32ed46442c51b6a23882c682fa7bf8f5c8162519))

### [0.5.61](https://github.com/ecomclub/app-ses/compare/v0.5.60...v0.5.61) (2022-12-08)


### Bug Fixes

* **cart-abandoned:** back delete cart not found or with app without auth ([d8c94b3](https://github.com/ecomclub/app-ses/commit/d8c94b3c259f011d29cb5bd3b8d98460b1721693))

### [0.5.60](https://github.com/ecomclub/app-ses/compare/v0.5.59...v0.5.60) (2022-12-08)


### Bug Fixes

* **cart-abandoned:** not delete carts not found or with app without auth ([4f0c755](https://github.com/ecomclub/app-ses/commit/4f0c75544f5eecbe9423e43248c55c8562440a70))

### [0.5.59](https://github.com/ecomclub/app-ses/compare/v0.5.58...v0.5.59) (2022-12-08)

### [0.5.58](https://github.com/ecomclub/app-ses/compare/v0.5.57...v0.5.58) (2022-12-08)


### Bug Fixes

* **cart-abandoned:** delete carts not found or with app without auth ([25662cf](https://github.com/ecomclub/app-ses/commit/25662cfa226e3413dd860743aa0220afb219be7b))

### [0.5.57](https://github.com/ecomclub/app-ses/compare/v0.5.56...v0.5.57) (2022-12-08)

### [0.5.56](https://github.com/ecomclub/app-ses/compare/v0.5.52...v0.5.56) (2022-12-08)


### Features

* enabling abandoned carts daemon again ([8be1d46](https://github.com/ecomclub/app-ses/commit/8be1d46a9638d1609cf99a0dd54a2729fa9dc8c0))


### Bug Fixes

* **cart-abandoned:** delete old carts and change order of getting carts ([2d3bb70](https://github.com/ecomclub/app-ses/commit/2d3bb704afd1cec438cc80681f8a5384fc090b85))
* **carts-abandoned:** bug fix when deleting old carts ([9018e2f](https://github.com/ecomclub/app-ses/commit/9018e2fb1866a4a78b89f7493409f47a32324e8f))
* **carts-abandoned:** fix getMonth function call and use of GROUP BY ([650d77b](https://github.com/ecomclub/app-ses/commit/650d77b8eb7ca96ff36f14354991363a6d5b4ba8))
* **carts-abandoned:** fix getMonth function call and use of GROUP BY ([#25](https://github.com/ecomclub/app-ses/issues/25)) ([9f547da](https://github.com/ecomclub/app-ses/commit/9f547da9b70d029062846430ec9522897c262a7d))
* **carts-abandoned:** use await in some functions ([5853132](https://github.com/ecomclub/app-ses/commit/5853132138ad5ec68de317dae0d6d4b380e06bb2))
* **save-carts:** add logs to identify failures ([422001c](https://github.com/ecomclub/app-ses/commit/422001c937f8e8f4a6063d727a6a7ba81daccfcf))
* **save-carts:** delete carts are not available ([c471ef1](https://github.com/ecomclub/app-ses/commit/c471ef1fbd1c8df76c9d29730999f904362f2ff3))
* **save-carts:** remove completed carts ([54bbf70](https://github.com/ecomclub/app-ses/commit/54bbf7098610b7af18b05d674873e1656fcd2cff))

### [0.5.55](https://github.com/ecomclub/app-ses/compare/v0.5.54...v0.5.55) (2022-12-07)


### Bug Fixes

* **carts-abandoned:** bug fix when deleting old carts ([9018e2f](https://github.com/ecomclub/app-ses/commit/9018e2fb1866a4a78b89f7493409f47a32324e8f))
* **carts-abandoned:** fix getMonth function call and use of GROUP BY ([650d77b](https://github.com/ecomclub/app-ses/commit/650d77b8eb7ca96ff36f14354991363a6d5b4ba8))

### [0.5.54](https://github.com/ecomclub/app-ses/compare/v0.5.53...v0.5.54) (2022-12-07)


### Bug Fixes

* **carts-abandoned:** fix getMonth function call and use of GROUP BY ([#25](https://github.com/ecomclub/app-ses/issues/25)) ([9f547da](https://github.com/ecomclub/app-ses/commit/9f547da9b70d029062846430ec9522897c262a7d))

### [0.5.53](https://github.com/ecomclub/app-ses/compare/v0.5.52...v0.5.53) (2022-11-30)


### Features

* enabling abandoned carts daemon again ([8be1d46](https://github.com/ecomclub/app-ses/commit/8be1d46a9638d1609cf99a0dd54a2729fa9dc8c0))


### Bug Fixes

* **cart-abandoned:** delete old carts and change order of getting carts ([2d3bb70](https://github.com/ecomclub/app-ses/commit/2d3bb704afd1cec438cc80681f8a5384fc090b85))
* **carts-abandoned:** use await in some functions ([5853132](https://github.com/ecomclub/app-ses/commit/5853132138ad5ec68de317dae0d6d4b380e06bb2))
* **save-carts:** delete carts are not available ([c471ef1](https://github.com/ecomclub/app-ses/commit/c471ef1fbd1c8df76c9d29730999f904362f2ff3))
* **save-carts:** remove completed carts ([54bbf70](https://github.com/ecomclub/app-ses/commit/54bbf7098610b7af18b05d674873e1656fcd2cff))

### [0.5.52](https://github.com/ecomclub/app-ses/compare/v0.5.51...v0.5.52) (2022-10-14)

### [0.5.51](https://github.com/ecomclub/app-ses/compare/v0.5.50...v0.5.51) (2022-10-14)


### Bug Fixes

* **carts-abandoned:** send only if final date is equal to send date ([4d2c794](https://github.com/ecomclub/app-ses/commit/4d2c79457a8d4e4e555cea45635fe1c2f78eb22e))

### [0.5.50](https://github.com/ecomclub/app-ses/compare/v0.5.49...v0.5.50) (2022-10-14)


### Bug Fixes

* **deps:** update @ecomplus/transactional-mails to v1.11.1 ([85eaf62](https://github.com/ecomclub/app-ses/commit/85eaf62d177550948bacdb244fcfc201b198bed5))

### [0.5.49](https://github.com/ecomclub/app-ses/compare/v0.5.48...v0.5.49) (2022-04-10)

### [0.5.48](https://github.com/ecomclub/app-ses/compare/v0.5.47...v0.5.48) (2022-04-09)


### Bug Fixes

* **abandoned-carts:** limit handled carts from up to 30 last days ([da4be53](https://github.com/ecomclub/app-ses/commit/da4be53ce6f8c6a5531d35963cf26bc550b0a03b))

### [0.5.47](https://github.com/ecomclub/app-ses/compare/v0.5.46...v0.5.47) (2022-04-08)

### [0.5.46](https://github.com/ecomclub/app-ses/compare/v0.5.45...v0.5.46) (2021-10-22)

### [0.5.45](https://github.com/ecomclub/app-ses/compare/v0.5.44...v0.5.45) (2021-10-21)

### [0.5.44](https://github.com/ecomclub/app-ses/compare/v0.5.43...v0.5.44) (2021-07-08)


### Bug Fixes

* **deps:** update @ecomplus/transactional-mails to v1.10.7 ([e0ed725](https://github.com/ecomclub/app-ses/commit/e0ed725664d799bc66f07d3c3d56468d256ef6b4))

### [0.5.43](https://github.com/ecomclub/app-ses/compare/v0.5.42...v0.5.43) (2021-05-29)

### [0.5.42](https://github.com/ecomclub/app-ses/compare/v0.5.41...v0.5.42) (2021-05-28)

### [0.5.41](https://github.com/ecomclub/app-ses/compare/v0.5.40...v0.5.41) (2021-05-21)

### [0.5.40](https://github.com/ecomclub/app-ses/compare/v0.5.39...v0.5.40) (2021-03-03)

### [0.5.39](https://github.com/ecomclub/app-ses/compare/v0.5.38...v0.5.39) (2021-03-03)

### [0.5.38](https://github.com/ecomclub/app-ses/compare/v0.5.37...v0.5.38) (2021-02-03)

### [0.5.37](https://github.com/ecomclub/app-ses/compare/v0.5.36...v0.5.37) (2020-11-25)

### [0.5.36](https://github.com/ecomclub/app-ses/compare/v0.5.35...v0.5.36) (2020-11-23)

### [0.5.35](https://github.com/ecomclub/app-ses/compare/v0.5.34...v0.5.35) (2020-11-23)

### [0.5.34](https://github.com/ecomclub/app-ses/compare/v0.5.26...v0.5.34) (2020-10-29)


### Bug Fixes

* **email-content:** skip new order email for negative status ([243f397](https://github.com/ecomclub/app-ses/commit/243f3979a2120e56915bebbc2dabd9b7a98ea813))
* **email-content:** skip new order email when main status is cancelled ([1222444](https://github.com/ecomclub/app-ses/commit/12224440a5a81b63fd1f4e7a97e8102067eb1ce3))
* **email-notification:** ensure considering last valid order status ([2d971d2](https://github.com/ecomclub/app-ses/commit/2d971d2984b1fb16391bbf317c92c0e44675e413))
* **email-notification:** fix checking last notified status ([8ecc673](https://github.com/ecomclub/app-ses/commit/8ecc67325e74aa682d4b7d797bd75dce51d618a5))
* **email-notification:** patch last valid status record ([d9c88c7](https://github.com/ecomclub/app-ses/commit/d9c88c74bf7e91c76445fa6c41fcc4212e40ee82))
* **email-notification:** preset subject and message after status check ([dcca6a5](https://github.com/ecomclub/app-ses/commit/dcca6a5ac8462c6092bf3c866537b35d5fcf83b1))
* **email-notification:** skip under analysis status for recent orders ([2279a59](https://github.com/ecomclub/app-ses/commit/2279a59a653e4be4b05213d3b17b4906884206b6))
* **retry-delay:** edit range delay for email retry to 30000~180000 ([02910f1](https://github.com/ecomclub/app-ses/commit/02910f1fddbd80cd691a1de12fa35f438b3191bc))

### [0.5.33](https://github.com/ecomclub/app-ses/compare/v0.5.32...v0.5.33) (2020-10-18)


### Bug Fixes

* **email-notification:** ensure considering last valid order status ([2d971d2](https://github.com/ecomclub/app-ses/commit/2d971d2984b1fb16391bbf317c92c0e44675e413))
* **email-notification:** patch last valid status record ([d9c88c7](https://github.com/ecomclub/app-ses/commit/d9c88c74bf7e91c76445fa6c41fcc4212e40ee82))
* **email-notification:** preset subject and message after status check ([dcca6a5](https://github.com/ecomclub/app-ses/commit/dcca6a5ac8462c6092bf3c866537b35d5fcf83b1))

### [0.5.32](https://github.com/ecomclub/app-ses/compare/v0.5.31...v0.5.32) (2020-10-18)


### Bug Fixes

* **email-notification:** skip under analysis status for recent orders ([2279a59](https://github.com/ecomclub/app-ses/commit/2279a59a653e4be4b05213d3b17b4906884206b6))

### [0.5.31](https://github.com/ecomclub/app-ses/compare/v0.5.30...v0.5.31) (2020-10-18)


### Bug Fixes

* **email-notification:** fix checking last notified status ([8ecc673](https://github.com/ecomclub/app-ses/commit/8ecc67325e74aa682d4b7d797bd75dce51d618a5))

### [0.5.30](https://github.com/ecomclub/app-ses/compare/v0.5.29...v0.5.30) (2020-10-18)


### Bug Fixes

* **email-content:** skip new order email when main status is cancelled ([1222444](https://github.com/ecomclub/app-ses/commit/12224440a5a81b63fd1f4e7a97e8102067eb1ce3))

### [0.5.29](https://github.com/ecomclub/app-ses/compare/v0.5.28...v0.5.29) (2020-10-18)


### Bug Fixes

* **email-content:** skip new order email for negative status ([243f397](https://github.com/ecomclub/app-ses/commit/243f3979a2120e56915bebbc2dabd9b7a98ea813))

### [0.5.28](https://github.com/ecomclub/app-ses/compare/v0.5.27...v0.5.28) (2020-10-08)

### [0.5.27](https://github.com/ecomclub/app-ses/compare/v0.5.26...v0.5.27) (2020-10-08)


### Bug Fixes

* **retry-delay:** edit range delay for email retry to 30000~180000 ([02910f1](https://github.com/ecomclub/app-ses/commit/02910f1fddbd80cd691a1de12fa35f438b3191bc))

### [0.5.26](https://github.com/ecomclub/app-ses/compare/v0.5.25...v0.5.26) (2020-09-28)


### Bug Fixes

* **deps:** update @ecomplus/transactional-mails to v1.8.0 ([0d183f7](https://github.com/ecomclub/app-ses/commit/0d183f774343a476ea038d020e5ac4c13cbd907c))
* **email-retry:** skip retry when error 4xx received from store api ([d0a4ed5](https://github.com/ecomclub/app-ses/commit/d0a4ed52e3a2cdb24f74d45b5c8fd64b1a87e957))

### [0.5.25](https://github.com/ecomclub/app-ses/compare/v0.5.21...v0.5.25) (2020-09-28)
### [0.5.25](https://github.com/ecomclub/app-ses/compare/v0.5.24...v0.5.25) (2020-09-23)


### Bug Fixes

* **deps:** fix @ecomplus/application-sdk version (sqlite) ([25fa501](https://github.com/ecomclub/app-ses/commit/25fa501b7c553a7302719d0c3cda92645657e49d))
* **deps:** update @ecomplus/application-sdk and transactional-mails ([8ebd9ca](https://github.com/ecomclub/app-ses/commit/8ebd9cad9dcccd9e1d1380660af9b4216a13f126))
* **retry:** one minute and retry on first fail ([75666bd](https://github.com/ecomclub/app-ses/commit/75666bd266797a598ed2f3cef5446f744bc28302))
* **deps:** update @ecomplus/transactional-mails to v1.8.0 ([0d183f7](https://github.com/ecomclub/app-ses/commit/0d183f774343a476ea038d020e5ac4c13cbd907c))
* **email-retry:** skip retry when error 4xx received from store api ([d0a4ed5](https://github.com/ecomclub/app-ses/commit/d0a4ed52e3a2cdb24f74d45b5c8fd64b1a87e957))

### [0.5.24](https://github.com/ecomclub/app-ses/compare/v0.5.23...v0.5.24) (2020-09-22)

### [0.5.23](https://github.com/ecomclub/app-ses/compare/v0.5.22...v0.5.23) (2020-09-22)


### Bug Fixes

* **deps:** fix @ecomplus/application-sdk version (sqlite) ([25fa501](https://github.com/ecomclub/app-ses/commit/25fa501b7c553a7302719d0c3cda92645657e49d))

### [0.5.22](https://github.com/ecomclub/app-ses/compare/v0.5.21...v0.5.22) (2020-09-22)


### Bug Fixes

* **deps:** update @ecomplus/application-sdk and transactional-mails ([8ebd9ca](https://github.com/ecomclub/app-ses/commit/8ebd9cad9dcccd9e1d1380660af9b4216a13f126))
* **retry:** one minute and retry on first fail ([75666bd](https://github.com/ecomclub/app-ses/commit/75666bd266797a598ed2f3cef5446f744bc28302))

### [0.5.21](https://github.com/ecomclub/app-ses/compare/v0.5.20...v0.5.21) (2020-09-22)


### Bug Fixes

* **email-notification:** included in_separation status ([b1cb32e](https://github.com/ecomclub/app-ses/commit/b1cb32ec5f1c97cafe928d8636fa76a69b528762))

### [0.5.20](https://github.com/ecomclub/app-ses/compare/v0.5.19...v0.5.20) (2020-09-02)

### [0.5.19](https://github.com/ecomclub/app-ses/compare/v0.5.18...v0.5.19) (2020-09-01)

### [0.5.18](https://github.com/ecomclub/app-ses/compare/v0.5.17...v0.5.18) (2020-07-15)

### [0.5.17](https://github.com/ecomclub/app-ses/compare/v0.5.16...v0.5.17) (2020-07-09)

### [0.5.16](https://github.com/ecomclub/app-ses/compare/v0.5.15...v0.5.16) (2020-07-08)

### [0.5.15](https://github.com/ecomclub/app-ses/compare/v0.5.14...v0.5.15) (2020-07-06)

### [0.5.14](https://github.com/ecomclub/app-ses/compare/v0.5.13...v0.5.14) (2020-07-05)


### Bug Fixes

* **templates:** preventing errors with stores without logo ([9dce730](https://github.com/ecomclub/app-ses/commit/9dce730f534660e4d3806de6c1822d2f0878ff21))

### [0.5.13](https://github.com/ecomclub/app-ses/compare/v0.5.12...v0.5.13) (2020-06-30)

### [0.5.12](https://github.com/ecomclub/app-ses/compare/v0.5.11...v0.5.12) (2020-06-01)

### [0.5.11](https://github.com/ecomclub/app-ses/compare/v0.5.10...v0.5.11) (2020-05-28)

### [0.5.10](https://github.com/ecomclub/app-ses/compare/v0.5.9...v0.5.10) (2020-05-21)

### [0.5.9](https://github.com/ecomclub/app-ses/compare/v0.5.8...v0.5.9) (2020-05-12)

### [0.5.8](https://github.com/ecomclub/app-ses/compare/v0.5.7...v0.5.8) (2020-05-11)


### Features

* custom_message for transactional-mails (optionaly) ([f7130cf](https://github.com/ecomclub/app-ses/commit/f7130cfecdb8eba66e9c6dd3333b7f735f113c71))
* custom_message for transactional-mails (optionaly) ([b1ef171](https://github.com/ecomclub/app-ses/commit/b1ef171360c87437568146a9d2812f91cc13da54))


### Bug Fixes

* **build:** market publish script ([471ca34](https://github.com/ecomclub/app-ses/commit/471ca34b4ee89a7cb911fa4b04ff2041ab7a5e8a))
* **publish:market:** install dotenv ([7f9f519](https://github.com/ecomclub/app-ses/commit/7f9f51963ffc38d45c6f582fb182b4cc25e49ed5))

### [0.5.7](https://github.com/ecomclub/app-ses/compare/v0.5.6...v0.5.7) (2020-04-21)


### Features

* **assets:** creating description file ([18ca175](https://github.com/ecomclub/app-ses/commit/18ca1756842e5049f6f63f45ee04ecc6d0c8a297))
* **icon:** creating a clearer icon for users ([4c83403](https://github.com/ecomclub/app-ses/commit/4c83403407c0e78cbb8e569292a7a127e21184a4))

### [0.5.6](https://github.com/ecomclub/app-ses/compare/v0.5.5...v0.5.6) (2020-04-17)

### [0.5.5](https://github.com/ecomclub/app-ses/compare/v0.5.4...v0.5.5) (2020-04-17)

### [0.5.4](https://github.com/ecomclub/app-ses/compare/v0.5.3...v0.5.4) (2020-04-17)

### [0.5.3](https://github.com/ecomclub/app-ses/compare/v0.5.2...v0.5.3) (2020-04-17)

### [0.5.2](https://github.com/ecomclub/app-ses/compare/v0.5.1...v0.5.2) (2020-04-17)

### [0.5.1](https://github.com/ecomclub/app-ses/compare/v0.5.0...v0.5.1) (2020-04-17)

## [0.5.0](https://github.com/ecomclub/app-ses/compare/v0.4.5...v0.5.0) (2020-04-17)

### [0.4.5](https://github.com/ecomclub/app-ses/compare/v0.4.4...v0.4.5) (2020-04-17)

### [0.4.4](https://github.com/ecomclub/app-ses/compare/v0.4.3...v0.4.4) (2020-04-15)

### [0.4.3](https://github.com/ecomclub/app-ses/compare/v0.4.2...v0.4.3) (2020-04-15)

### [0.4.2](https://github.com/ecomclub/app-ses/compare/v0.3.0...v0.4.2) (2020-04-15)


### Features

* fetch data from store-api ([d642069](https://github.com/ecomclub/app-ses/commit/d642069cfedb00865a739976e9784c1e546be2df))
* generate hash for unsubscribe links ([3d09fa3](https://github.com/ecomclub/app-ses/commit/3d09fa3b2ecc8965ac57314c82d7d465cebf8f54))
* handle amazon bounce and complaint notifications ([1ceb23a](https://github.com/ecomclub/app-ses/commit/1ceb23a8ca97b3b2b0dd293d6c66141d2518a7e0))
* i18n for email subject ([b367faa](https://github.com/ecomclub/app-ses/commit/b367faa5860a98f242d14f5ff49725457b862e4a))
* inserts user into an unsubscribed list ([3e186cb](https://github.com/ecomclub/app-ses/commit/3e186cb153e92a681a0f5b68522cee19a8261fa4))
* new mail actions ([096303b](https://github.com/ecomclub/app-ses/commit/096303ba388497dc81ce8799ef51e1b46f3b1604))
* new mail templates ([c2d6ad7](https://github.com/ecomclub/app-ses/commit/c2d6ad7535640cb0535c84650504d5e7492d41a3))
* post hidden_metafields if some resource is unavailable ([32685b1](https://github.com/ecomclub/app-ses/commit/32685b196919aa4d2b202b66fc712c93e8c421be))
* register carts to check if they were later abandoned ([1aa2966](https://github.com/ecomclub/app-ses/commit/1aa296631d86adb964e7b8a7190e0ceb9c685af6))
* search for abandoned cart ([cecdff5](https://github.com/ecomclub/app-ses/commit/cecdff598b2009a6c2212ecb2070b451d4459649))
* sent abandoned carts ([2d16327](https://github.com/ecomclub/app-ses/commit/2d1632791b8f011a0591be825e1351c3b1c9abd2))
* **mail-dispach:** using setTimeOut to create order queue ([3299fbe](https://github.com/ecomclub/app-ses/commit/3299fbeffe7350c27adc057a972ffff3e6172060))
* start using @ecomplus/transactional-mails ([ee0590e](https://github.com/ecomclub/app-ses/commit/ee0590e24ee900ba031fd9001eebb9b9cdaa2f6d))
* unsubscribe mail route ([9a6855a](https://github.com/ecomclub/app-ses/commit/9a6855ab22f3c13039e6889dfeaaafde8c937241))
* uses language in the application configuration ([dca5c33](https://github.com/ecomclub/app-ses/commit/dca5c332d4cedec6c480fe0b50968c2eabd90cbf))
* using express-app-boilerplate ([20a2864](https://github.com/ecomclub/app-ses/commit/20a28646afe0c1a49582acf6f7d25261089afdc7))
* using express-app-boilerplate ([a52d19f](https://github.com/ecomclub/app-ses/commit/a52d19fc726059ed767a9cefaf25908456e96250))
* using express-app-boilerplate ([391365b](https://github.com/ecomclub/app-ses/commit/391365b9dadbd613f2a5b36600e83fc5c0fc379f))


### Bug Fixes

* fix app.json (JSON syntax error) ([0a11240](https://github.com/ecomclub/app-ses/commit/0a11240d1123763cf7e063b960be39042bc085f1))
* sent headers and reply-to ([5661bae](https://github.com/ecomclub/app-ses/commit/5661baed715c8806889301f0c1187e23315d3317))
* **mail-triggers:** subject name ([83cada5](https://github.com/ecomclub/app-ses/commit/83cada51be9131368b244e1a19e38f80229564cf))
* **mail-triggers.js:** prevent sending repeated emails ([63351df](https://github.com/ecomclub/app-ses/commit/63351dfcb0ee86fb89b7f97d4a40cba2530766a9))
* **settings:** typo in cctolojista description ([970fdb6](https://github.com/ecomclub/app-ses/commit/970fdb62a11a565127e550ce44ff85023dbf70f1))
