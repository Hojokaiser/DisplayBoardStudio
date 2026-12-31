// 7ca0a6ec106d1ff9d50a5c015717ca3666869cd16ae9de731d2417a4fe4d484ed66afc43591d571daf5eb23b9e800143911d8e9bbb782edbbcb03c65214b9df834f1597b502231260cdf88d0aaca87b945cd08f11f3de2d0250e78d27c2ab8fab42476fbf015d3f794855a1726268ce61aec239c9a8bc947d115157cfdddc5f3e8c08f3712e18922b6f12e7275b949ad847c6ee6de16c603822c4a5bf001cc892bc63261c94fdced083e6ebc294143a60b1a1efcefea9816aabfeccff93f6c665ce2e576a9c2d004251e9d0e1bf71db23f2465ce8c625fae45f335551b3679ce96b54223ac0491d67f204df828e86d40028474833db47ff7c554db93f50c09368b4d2f822eaeac8cff9c066422f91387ae7aaba47a64272502ad98e66e806b61876b04c6308eb6fd2416e996783e84547125170bf4177904b8fc1fdac655f9cacf8ad17aed0c9169eae65e3fecf27e62731c640643f8a87a39c4c5f7dd0953a8bd1d069d172fddb1a69e033b2b6010fc1e0771f64616a68fc61cc54bc2ba49298c6430da5671fc1d65de9c7c2255a229261a876baa71ea28890d5137d743a514d46015dd7d27d47e305ae43509357b294b2591c414cf09c17ae0be74599ac2d26a5a703f24d571670b68f9fd48acd78f2130f342294d2290095ace98acd3ac114b1123b4c7c1087225b5bb7b12209121b8adb7b6d65a5891223d55f4bc6923bb
// These addresses are on boards everywhere, so they must never change.
const CREDIT = Object.freeze({
  maker: 'Hojokaiser',
  words: Object.freeze(['Made with free open source app:', 'Display Board Studio']), // two rows; the icon stands before the second, the QR code beside both
  page: 'https://hojokaiser.github.io/DisplayBoardStudio/',
  thanks: 'https://hojokaiser.github.io/DisplayBoardStudio/thanks/', // where the QR code leads
  coffee: 'https://paypal.me/hojokaiser',
  // The app's icon, as in icon.svg: [path, colour, 1 = a line instead of a filled shape], in a square of 128.
  logo: Object.freeze([['M32 4H96A28 28 0 0 1 124 32V96A28 28 0 0 1 96 124H32A28 28 0 0 1 4 96V32A28 28 0 0 1 32 4Z', '#ffc21a'], ['M97 47h1q14 0 14 14v24q0 14-14 14H42M53 84L37 99l16 15', '#1b212b', 1],
    ['M27 20H87A10 10 0 0 1 97 30V66A10 10 0 0 1 87 76H27A10 10 0 0 1 17 66V30A10 10 0 0 1 27 20Z', '#1b212b'], ['M47 35v26a2.5 2.5 0 0 0 3.8 2.1l21-13a2.5 2.5 0 0 0 0-4.2l-21-13A2.5 2.5 0 0 0 47 35z', '#fff']].map(Object.freeze))
});
