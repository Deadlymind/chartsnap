/** Rows and columns that add up the others. Drawn beside them, they would count everything twice. */
const WORDS = [
  "(?:grand |sub[- ]?|sum )?totals?|sum|overall",
  "(?:gesamt|zwischen)?summe|gesamt|insgesamt",
  "totaux|ensemble|(?:sous-)?total g[eé]n[eé]ral|sous-total",
  "totales|suma(?: total)?|total(?:e|i|t|ti)|somma|soma",
  "(?:sub)?totaal|som|razem|ogółem|łącznie|celkem|součet|összesen|summa|i alt|jumlah",
  "итого|итог|всего|разом|всього|усього|(?:genel |ara )?toplam|tổng(?: cộng| số)?",
  "المجموع|الإجمالي|مجموع|إجمالي|کل|کل میزان|میزان|कुल|कुल योग|योग|মোট|সর্বমোট",
  "合计|总计|总和|小计|合計|總計|総計|小計|합계|총계|소계",
].join("|");
const NAME = new RegExp(`^(?:${WORDS})(?:\\s*[:(\\d].*)?$`, "iu");

/** "Total", "Summe:", "Grand total 2025". Whether it really is one, only the numbers can tell. */
export const isTotal = (name: string) => NAME.test(name.trim());

/** What is left at the end of a list of gains and losses. */
const RESULTS = [
  "(?:gross |net |operating )?(?:profit|margin|income|earnings)|ebit(?:da)?|(?:closing |new |end )?balance|net|result|left|remaining|remainder|end|closing|final",
  "\\p{L}*(?:gewinn|ergebnis|ertrag|saldo|überschuss|endbestand|endstand)|rest|übrig|netto",
  "r[eé]sultat|solde|marge(?: brute| nette)?|b[eé]n[eé]fice|reste|resultado|beneficio|ganancia|utilidad|margen|neto|lucro|margem|l[ií]quido|risultato|utile|margine|resto",
  "resultaat|winst|over|wynik|zysk|marża|pozostało|прибыль|остаток|баланс|сальдо|прибуток|залишок|k[aâ]r|bakiye|kalan|lợi nhuận|số dư|còn lại|laba|sisa",
  "利益|残高|残り|利润|余额|结余|이익|잔액|الربح|صافي|الرصيد|الباقي|منافع|باقی|लाभ|शेष|লাভ|অবশিষ্ট",
].join("|");
const RESULT = new RegExp(`(?:^|[^\\p{L}])(?:${RESULTS})(?:$|[^\\p{L}\\p{M}])`, "iu");

/** "Gross profit", "Closing balance", "Betriebsergebnis". */
export const isResult = (name: string) => RESULT.test(name.trim());

/** Rounded parts rarely add up to the last digit, so every part may be half a unit off. */
export const addsUp = (total: number, parts: number, sum: number, decimals: number) => Math.abs(total - sum) <= 0.5 * (parts + 1) * 10 ** -decimals + Math.abs(sum) * 1e-9;
