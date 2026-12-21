import type { NewBook, SeriesInput } from './library/service.js';

/**
 * The sample library shown on the design canvas, for trying the app before adding real books.
 * Page counts follow common editions; finish dates are made up to give the Stats tab some history.
 */
export const SAMPLE_SERIES: SeriesInput[] = [
  {
    name: 'Remembrance of Earth’s Past',
    volumes: [
      { position: 1, title: 'The Three-Body Problem' },
      { position: 2, title: 'The Dark Forest' },
      { position: 3, title: 'Death’s End' },
    ],
  },
  {
    name: 'The Neapolitan Novels',
    volumes: [
      { position: 1, title: 'My Brilliant Friend' },
      { position: 2, title: 'The Story of a New Name' },
      { position: 3, title: 'Those Who Leave and Those Who Stay' },
      { position: 4, title: 'The Story of the Lost Child' },
    ],
  },
  {
    name: 'The Broken Earth',
    volumes: [
      { position: 1, title: 'The Fifth Season' },
      { position: 2, title: 'The Obelisk Gate' },
      { position: 3, title: 'The Stone Sky' },
    ],
  },
  {
    name: 'Earthsea',
    volumes: [
      { position: 1, title: 'A Wizard of Earthsea' },
      { position: 2, title: 'The Tombs of Atuan' },
      { position: 3, title: 'The Farthest Shore' },
      { position: 4, title: 'Tehanu' },
      { position: 5, title: 'Tales from Earthsea' },
      { position: 6, title: 'The Other Wind' },
    ],
  },
];

const inSeries = (name: string, position: number) => ({ series: { name, position } });
const rep = (n: number) => inSeries('Remembrance of Earth’s Past', n);
const nea = (n: number) => inSeries('The Neapolitan Novels', n);
const be = (n: number) => inSeries('The Broken Earth', n);
const ea = (n: number) => inSeries('Earthsea', n);
const read = (finishedAt: string) => ({ shelf: 'read' as const, finishedAt });

export const SAMPLE_BOOKS: NewBook[] = [
  // Reading
  {
    title: 'The Dark Forest', authors: ['Liu Cixin'], pageCount: 512, shelf: 'reading', ...rep(2),
    description: 'Earth has four centuries before the Trisolaran fleet arrives, and the enemy can watch every room on the planet. The Wallfacer Project gives four people unlimited resources and the right to keep their plans to themselves. One of them, Luo Ji, has no idea why he was picked.',
  },
  {
    title: 'Station Eleven', authors: ['Emily St. John Mandel'], pageCount: 333, shelf: 'reading',
    description: 'A flu pandemic ends the world as it was. Twenty years on, the Traveling Symphony, a troupe of actors and musicians, walks between the settlements around the Great Lakes, performing Shakespeare.',
  },
  // To read
  {
    title: 'Death’s End', authors: ['Liu Cixin'], pageCount: 604, shelf: 'to_read', ...rep(3),
    description: 'Cheng Xin, an aerospace engineer from the early twenty-first century, wakes from hibernation into the Deterrence Era and is handed the switch that keeps the Trisolarans at bay.',
  },
  {
    title: 'The Obelisk Gate', authors: ['N. K. Jemisin'], pageCount: 410, shelf: 'to_read', ...be(2),
    description: 'Essun shelters in Castrima, a community built inside a giant geode, where her old mentor Alabaster tells her what the obelisks are for. Far to the south, her daughter Nassun is learning what she can do.',
  },
  {
    title: 'The Stone Sky', authors: ['N. K. Jemisin'], pageCount: 416, shelf: 'to_read', ...be(3),
    description: 'Essun and Nassun, now far apart, each set out to use the Obelisk Gate. Essun means to bring the Moon back and end the Seasons. Nassun means something much worse.',
  },
  {
    title: 'A Wizard of Earthsea', authors: ['Ursula K. Le Guin'], pageCount: 183, shelf: 'to_read', ...ea(1),
    description: 'At the school for wizards on Roke, a proud boy called Sparrowhawk tries a spell to show off and lets a shadow loose in the world. Then he has to hunt it down.',
  },
  {
    title: 'Those Who Leave and Those Who Stay', authors: ['Elena Ferrante'], pageCount: 418, shelf: 'to_read', ...nea(3),
    description: 'Elena publishes a novel, marries a professor and moves to Florence. Lila, back in Naples, works in a sausage factory and is pulled into the labour fights of the late sixties.',
  },
  {
    title: 'Tomorrow, and Tomorrow, and Tomorrow', authors: ['Gabrielle Zevin'], pageCount: 401, shelf: 'to_read',
    description: 'Sam and Sadie meet as children in a hospital game room in Los Angeles. Years later, as students in Cambridge, Massachusetts, they start making video games together.',
  },
  {
    title: 'The Overstory', authors: ['Richard Powers'], pageCount: 502, shelf: 'to_read',
    description: 'Nine Americans, each tied to trees in a different way, are drawn into the fight to save the last old-growth forests.',
  },
  // Read
  {
    title: 'The Three-Body Problem', authors: ['Liu Cixin'], pageCount: 400, ...read('2025-11-15'), ...rep(1),
    description: 'During the Cultural Revolution, a young astrophysicist at a secret military base sends a signal into space. Decades later, a nanomaterials researcher is drawn into a run of scientists’ suicides and a strange VR game set on a world with three suns.',
  },
  {
    title: 'My Brilliant Friend', authors: ['Elena Ferrante'], pageCount: 331, ...read('2026-02-15'), ...nea(1),
    description: 'Elena and Lila grow up in a poor, violent neighbourhood of 1950s Naples. Elena stays in school; Lila, the sharper of the two, is kept out of it, and their friendship turns into a lifelong rivalry.',
  },
  {
    title: 'The Story of a New Name', authors: ['Elena Ferrante'], pageCount: 471, ...read('2026-04-15'), ...nea(2),
    description: 'Lila marries at sixteen, and the marriage goes wrong on the wedding day. Elena leaves Naples to study at the university in Pisa.',
  },
  {
    title: 'The Fifth Season', authors: ['N. K. Jemisin'], pageCount: 468, ...read('2025-08-15'), ...be(1),
    description: 'In the Stillness, a continent shaken by quakes, a Season of ash is beginning. Essun, who can move the earth and has spent her life hiding it, sets out after the husband who killed their son and took their daughter.',
  },
  {
    title: 'Piranesi', authors: ['Susanna Clarke'], pageCount: 272, ...read('2026-01-15'),
    description: 'Piranesi lives in a house of endless marble halls, lined with statues, with tides on the lower floors. Twice a week he meets the only other living person he knows of, whom he calls the Other.',
  },
  {
    title: 'Klara and the Sun', authors: ['Kazuo Ishiguro'], pageCount: 303, ...read('2026-06-15'),
    description: 'Klara is an Artificial Friend, picked from a shop window to keep company with Josie, a teenage girl who is often ill. She watches the family closely and puts great faith in the Sun.',
  },
  {
    title: 'The God of Small Things', authors: ['Arundhati Roy'], pageCount: 321, ...read('2026-09-15'),
    description: 'Ayemenem, Kerala, 1969. The twins Estha and Rahel live through the visit of their English cousin, Sophie Mol, and a few days that break their family over who is allowed to love whom.',
  },
  {
    title: 'Convenience Store Woman', authors: ['Sayaka Murata'], pageCount: 163, ...read('2026-03-15'),
    description: 'Keiko Furukura has worked at the same Tokyo convenience store for eighteen years and is good at it. Her family and friends keep asking when she will get a proper job, or a husband.',
  },
  {
    title: 'The Housekeeper and the Professor', authors: ['Yoko Ogawa'], pageCount: 180, ...read('2026-11-15'),
    description: 'A housekeeper is sent to work for a retired mathematician whose memory lasts only eighty minutes. Each morning she introduces herself again, and he shows her and her young son what numbers can do.',
  },
  {
    title: 'Project Hail Mary', authors: ['Andy Weir'], pageCount: 476, ...read('2025-01-15'),
    description: 'Ryland Grace wakes up alone on a spaceship with no memory of how he got there. Slowly he remembers that he is a science teacher, sent to save Earth from a microbe that is dimming the Sun.',
  },
  {
    title: 'Circe', authors: ['Madeline Miller'], pageCount: 393, ...read('2025-03-15'),
    description: 'Circe, a daughter of the sun god Helios, finds she has a gift for witchcraft and is banished to the island of Aiaia. Over the centuries she meets Daedalus, the Minotaur and Odysseus.',
  },
  {
    title: 'Pachinko', authors: ['Min Jin Lee'], pageCount: 490, ...read('2025-05-15'),
    description: 'Sunja, pregnant and unmarried in 1930s Korea, marries a young minister and moves with him to Osaka. The book follows her family through four generations of Koreans living in Japan.',
  },
  {
    title: 'A Gentleman in Moscow', authors: ['Amor Towles'], pageCount: 462, ...read('2025-10-15'),
    description: 'In 1922 a Bolshevik tribunal sentences Count Alexander Rostov to house arrest in the Metropol, a grand hotel across from the Kremlin. He lives there for the next three decades.',
  },
  {
    title: 'Normal People', authors: ['Sally Rooney'], pageCount: 273, ...read('2024-02-15'),
    description: 'Connell and Marianne grow up in the same small town in the west of Ireland, and keep falling in and out of each other’s lives through school and then Trinity College Dublin.',
  },
  {
    title: 'Never Let Me Go', authors: ['Kazuo Ishiguro'], pageCount: 288, ...read('2024-06-15'),
    description: 'Kathy looks back on her years at Hailsham, an English boarding school, with her friends Ruth and Tommy, and on what the students there were being raised for.',
  },
  {
    title: 'The Road', authors: ['Cormac McCarthy'], pageCount: 287, ...read('2024-08-15'),
    description: 'A father and his young son walk south through a burned, ash-covered America towards the coast, with everything they own in a shopping cart.',
  },
  {
    title: 'Exhalation', authors: ['Ted Chiang'], pageCount: 350, ...read('2024-12-15'),
    description: 'Nine stories about time travel, free will, digital pets that grow up, and a mechanical scientist who takes apart his own brain to see how it works.',
  },
  {
    title: 'Norwegian Wood', authors: ['Haruki Murakami'], pageCount: 296, ...read('2023-04-15'),
    description: 'In late-1960s Tokyo, a student called Toru Watanabe is torn between Naoko, his dead best friend’s fragile girlfriend, and Midori, a lively classmate.',
  },
  {
    title: 'Beloved', authors: ['Toni Morrison'], pageCount: 324, ...read('2023-07-15'),
    description: 'After escaping slavery, Sethe lives in a house in Ohio haunted by the ghost of her baby daughter. Then a young woman who calls herself Beloved arrives.',
  },
  {
    title: 'The Martian', authors: ['Andy Weir'], pageCount: 369, ...read('2023-10-15'),
    description: 'Left for dead after a dust storm, the astronaut Mark Watney is stranded alone on Mars and has to grow food and fix machines until someone can reach him.',
  },
];
