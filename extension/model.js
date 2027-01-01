// Content scripts share an isolated world on the page.
function catalogModel(title, brand = '', ozon = false) {
  const normalize = s => s.normalize('NFKC').toLowerCase().replaceAll('ё', 'е').trim();
  const source = normalize(title);
  if (!source || /…|\.{3}/u.test(source)) return null;

  // Movedesk names the frame and tabletop finish together, before the material.
  // On Ozon width and depth are selectable within Basic. Keep board thickness.
  const desk = source.match(/^(.*\bmovedesk basic)\s+((?:черный|белый|антрацит|серый|графит)\s*\/\s*[а-я -]+),\s*(лдсп egger\s+\d+(?:[.,]\d+)?\s*[хx×]\s*\d+(?:[.,]\d+)?\s*[хx×]\s*\d+(?:[.,]\d+)?\s*см)$/u);
  if (desk) {
    const dimensions = desk[3].split(/\s*[хx×]\s*/u);
    if (ozon) {
      return {
        key: JSON.stringify([normalize(brand), desk[1], 'лдсп egger', dimensions[2]]),
        colors: desk[2] + ' ' + desk[3],
        knownFamily: true
      };
    }
    return { key: JSON.stringify([normalize(brand), desk[1], desk[3]]), colors: desk[2] };
  }

  const finishes = [
    'дуб небраска(?: натуральный)?', 'дуб канзас(?: коричневый)?', 'ясень тронхейм',
    'белый премиум', 'серый асфальт', 'венге', 'графит', 'антрацит',
    '(?:бел|черн|сер|красн|зелен|желт|розов|бежев|фиолетов|оранжев|коричнев|голуб)(?:ый|ой|ая|ое|ые)',
    'син(?:ий|яя|ее|ие)', 'black', 'white', 'grey', 'gray', 'blue', 'green', 'red', 'pink'
  ];
  const color = new RegExp('(?<![\\p{L}\\d])(?:цвет\\s*[:–-]?\\s*)?(?:' + finishes.join('|') + ')(?![\\p{L}\\d])', 'gu');
  const colors = [];
  const base = source.replace(color, value => {
    colors.push(value);
    return ' ';
  }).replace(/(?<=\d)[.,](?=\d)/g, '.')
    .replace(/(?<=\d)\s*[хx×]\s*(?=\d)/g, 'x')
    .replace(/[^\p{L}\d.+-]+/gu, ' ').replace(/\s+/g, ' ').trim();
  // A generic title like "Стол белый" says too little about the model.
  const words = base.split(' ');
  const distinctive = words.some(w => /[a-z]/.test(w) && w.length >= 2 && !/^[\dx.]+$/.test(w))
    || words.some(w => /\d/.test(w)) || (brand && words.length >= 3);
  if (!distinctive || words.length < 2) return null;
  return { key: JSON.stringify([normalize(brand), base]), colors: colors.join('/') };
}
