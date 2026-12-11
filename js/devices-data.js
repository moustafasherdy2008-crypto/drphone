/* =========================================================
   قائمة مبدئية بأشهر الموديلات (تُدمج مع الأجهزة اللي دخلت قبل كده)
   ========================================================= */
(function () {
  "use strict";

  var BRANDS = [
    ["iPhone", ["ايفون", "آيفون", "ابل", "apple"], [
      "iPhone 6", "iPhone 6s", "iPhone 7", "iPhone 7 Plus", "iPhone 8", "iPhone 8 Plus",
      "iPhone X", "iPhone XR", "iPhone XS", "iPhone XS Max",
      "iPhone 11", "iPhone 11 Pro", "iPhone 11 Pro Max",
      "iPhone 12 mini", "iPhone 12", "iPhone 12 Pro", "iPhone 12 Pro Max",
      "iPhone 13 mini", "iPhone 13", "iPhone 13 Pro", "iPhone 13 Pro Max",
      "iPhone 14", "iPhone 14 Plus", "iPhone 14 Pro", "iPhone 14 Pro Max",
      "iPhone 15", "iPhone 15 Plus", "iPhone 15 Pro", "iPhone 15 Pro Max",
      "iPhone 16", "iPhone 16 Plus", "iPhone 16 Pro", "iPhone 16 Pro Max",
      "iPhone SE 2020", "iPhone SE 2022"
    ]],
    ["Samsung", ["سامسونج", "سامسونغ", "سامسونك"], [
      "Samsung Galaxy A03", "Samsung Galaxy A04", "Samsung Galaxy A04s", "Samsung Galaxy A05", "Samsung Galaxy A05s",
      "Samsung Galaxy A12", "Samsung Galaxy A13", "Samsung Galaxy A14", "Samsung Galaxy A15", "Samsung Galaxy A16",
      "Samsung Galaxy A21s", "Samsung Galaxy A22", "Samsung Galaxy A23", "Samsung Galaxy A24", "Samsung Galaxy A25",
      "Samsung Galaxy A31", "Samsung Galaxy A32", "Samsung Galaxy A33", "Samsung Galaxy A34", "Samsung Galaxy A35",
      "Samsung Galaxy A51", "Samsung Galaxy A52", "Samsung Galaxy A52s", "Samsung Galaxy A53", "Samsung Galaxy A54", "Samsung Galaxy A55",
      "Samsung Galaxy A72", "Samsung Galaxy A73",
      "Samsung Galaxy M13", "Samsung Galaxy M23", "Samsung Galaxy M33", "Samsung Galaxy M53",
      "Samsung Galaxy J5", "Samsung Galaxy J7",
      "Samsung Galaxy S20", "Samsung Galaxy S21", "Samsung Galaxy S21 FE", "Samsung Galaxy S22", "Samsung Galaxy S22 Ultra",
      "Samsung Galaxy S23", "Samsung Galaxy S23 Ultra", "Samsung Galaxy S24", "Samsung Galaxy S24 Ultra", "Samsung Galaxy S25",
      "Samsung Galaxy Note 10", "Samsung Galaxy Note 20"
    ]],
    ["Xiaomi", ["شاومي", "شياومي", "شاومى", "ريدمي", "redmi", "بوكو", "poco"], [
      "Redmi 9", "Redmi 9A", "Redmi 9C", "Redmi 10", "Redmi 10A", "Redmi 10C",
      "Redmi 12", "Redmi 12C", "Redmi 13C", "Redmi 14C", "Redmi 15C",
      "Redmi A1", "Redmi A2", "Redmi A3", "Redmi A5",
      "Redmi Note 9", "Redmi Note 10", "Redmi Note 11", "Redmi Note 12", "Redmi Note 13", "Redmi Note 14",
      "Poco M3", "Poco M5", "Poco M6", "Poco X3", "Poco X5", "Poco X6",
      "Xiaomi 11", "Xiaomi 12", "Xiaomi 13", "Xiaomi 14"
    ]],
    ["Oppo", ["اوبو", "أوبو", "اوبو"], [
      "Oppo A15", "Oppo A16", "Oppo A17", "Oppo A18", "Oppo A31", "Oppo A52", "Oppo A53",
      "Oppo A54", "Oppo A57", "Oppo A58", "Oppo A77", "Oppo A78", "Oppo A79",
      "Oppo Reno 6", "Oppo Reno 7", "Oppo Reno 8", "Oppo Reno 10", "Oppo Reno 11", "Oppo Reno 12"
    ]],
    ["Infinix", ["انفينكس", "إنفينكس", "انفنكس"], [
      "Infinix Smart 6", "Infinix Smart 7", "Infinix Smart 8",
      "Infinix Hot 10", "Infinix Hot 11", "Infinix Hot 12", "Infinix Hot 30", "Infinix Hot 40", "Infinix Hot 50",
      "Infinix Note 10", "Infinix Note 12", "Infinix Note 30", "Infinix Note 40",
      "Infinix Zero 8", "Infinix Zero 20", "Infinix Zero 30"
    ]],
    ["Tecno", ["تكنو", "تكنو", "تيكو"], [
      "Tecno Spark 7", "Tecno Spark 8", "Tecno Spark 9", "Tecno Spark 10", "Tecno Spark 20", "Tecno Spark 30",
      "Tecno Camon 17", "Tecno Camon 18", "Tecno Camon 19", "Tecno Camon 20", "Tecno Camon 30",
      "Tecno Pova 3", "Tecno Pova 4", "Tecno Pova 5", "Tecno Pova 6",
      "Tecno Pop 5", "Tecno Pop 6"
    ]],
    ["Realme", ["ريلمي", "ريلمى", "ريال مي"], [
      "Realme C21", "Realme C25", "Realme C30", "Realme C33", "Realme C35", "Realme C51", "Realme C53",
      "Realme C55", "Realme C61", "Realme C63", "Realme C65",
      "Realme 8", "Realme 9", "Realme 9i", "Realme 10", "Realme 11", "Realme 11x", "Realme 12", "Realme 12x",
      "Realme Narzo 50", "Realme Narzo 60", "Realme Narzo 70"
    ]],
    ["Honor", ["هونر", "هونور", "شرف"], [
      "Honor 8A", "Honor 8X", "Honor 9X", "Honor 10 Lite", "Honor 50 Lite", "Honor 70", "Honor 90",
      "Honor X5", "Honor X6", "Honor X7", "Honor X8", "Honor X9",
      "Honor Magic 4", "Honor Magic 5"
    ]]
  ];

  var list = [];
  for (var i = 0; i < BRANDS.length; i++) {
    var label = BRANDS[i][0], aliases = BRANDS[i][1], models = BRANDS[i][2];
    for (var j = 0; j < models.length; j++) {
      list.push({ n: models[j], b: label, a: aliases });
    }
  }
  window.STARTER_DEVICES = list;
})();
