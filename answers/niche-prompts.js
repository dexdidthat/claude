// Prompts for Niche. Every list is ordered from the most obvious answer to the most obscure:
// the further down the list an answer is, the more it's worth.
// aliases map other spellings to an answer. lastWord lets "Abraham Lincoln" match "Lincoln".

module.exports = [
  {
    id: 'asia',
    text: 'Name a country in Asia',
    answers: ['China','Japan','India','South Korea','Thailand','Vietnam','Indonesia','Philippines','North Korea','Pakistan','Malaysia','Singapore','Russia','Saudi Arabia','Israel','Iran','Iraq','Afghanistan','Turkey','Nepal','Bangladesh','Sri Lanka','Mongolia','Taiwan','Cambodia','Laos','Myanmar','United Arab Emirates','Qatar','Kazakhstan','Jordan','Lebanon','Syria','Kuwait','Yemen','Oman','Bhutan','Maldives','Uzbekistan','Georgia','Armenia','Azerbaijan','Kyrgyzstan','Tajikistan','Turkmenistan','Brunei','Bahrain','Timor-Leste','Cyprus','Palestine'],
    aliases: { 'korea': 'South Korea', 'republic of korea': 'South Korea', 'dprk': 'North Korea', 'uae': 'United Arab Emirates', 'emirates': 'United Arab Emirates', 'burma': 'Myanmar', 'east timor': 'Timor-Leste', 'turkiye': 'Turkey', 'brunei darussalam': 'Brunei', 'viet nam': 'Vietnam', 'persia': 'Iran', 'ksa': 'Saudi Arabia' },
  },
  {
    id: 'europe',
    text: 'Name a country in Europe',
    answers: ['France','Germany','Italy','Spain','United Kingdom','Greece','Portugal','Ireland','Netherlands','Switzerland','Sweden','Norway','Russia','Poland','Belgium','Austria','Denmark','Finland','Iceland','Ukraine','Czech Republic','Hungary','Croatia','Romania','Turkey','Serbia','Bulgaria','Monaco','Vatican City','Luxembourg','Slovakia','Slovenia','Estonia','Latvia','Lithuania','Belarus','Albania','Malta','Cyprus','Bosnia and Herzegovina','Montenegro','Moldova','North Macedonia','Kosovo','Georgia','Armenia','Azerbaijan','Kazakhstan','Andorra','Liechtenstein','San Marino'],
    aliases: { 'uk': 'United Kingdom', 'great britain': 'United Kingdom', 'britain': 'United Kingdom', 'england': 'United Kingdom', 'scotland': 'United Kingdom', 'wales': 'United Kingdom', 'northern ireland': 'United Kingdom', 'holland': 'Netherlands', 'czechia': 'Czech Republic', 'vatican': 'Vatican City', 'holy see': 'Vatican City', 'bosnia': 'Bosnia and Herzegovina', 'macedonia': 'North Macedonia', 'turkiye': 'Turkey', 'republic of ireland': 'Ireland', 'eire': 'Ireland' },
  },
  {
    id: 'africa',
    text: 'Name a country in Africa',
    answers: ['Egypt','South Africa','Nigeria','Kenya','Morocco','Ethiopia','Ghana','Madagascar','Somalia','Sudan','Algeria','Libya','Tunisia','Uganda','Rwanda','Tanzania','Zimbabwe','Democratic Republic of the Congo','Senegal','Cameroon','Ivory Coast','Angola','Mali','Zambia','Namibia','Botswana','Mozambique','Niger','Chad','Liberia','Sierra Leone','Malawi','South Sudan','Burkina Faso','Guinea','Benin','Togo','Gabon','Eritrea','Djibouti','Mauritania','Mauritius','Lesotho','Eswatini','Burundi','Republic of the Congo','Central African Republic','Gambia','Guinea-Bissau','Equatorial Guinea','Cape Verde','Comoros','Seychelles','Sao Tome and Principe'],
    aliases: { 'drc': 'Democratic Republic of the Congo', 'dr congo': 'Democratic Republic of the Congo', 'congo': 'Democratic Republic of the Congo', 'congo kinshasa': 'Democratic Republic of the Congo', 'zaire': 'Democratic Republic of the Congo', 'congo brazzaville': 'Republic of the Congo', 'cote divoire': 'Ivory Coast', 'cote d ivoire': 'Ivory Coast', 'swaziland': 'Eswatini', 'cabo verde': 'Cape Verde', 'car': 'Central African Republic', 'sao tome': 'Sao Tome and Principe' },
  },
  {
    id: 'states',
    text: 'Name a U.S. state',
    answers: ['California','Texas','Florida','New York','Hawaii','Alaska','Washington','Nevada','Arizona','Colorado','Illinois','Georgia','Ohio','Michigan','Massachusetts','Pennsylvania','New Jersey','North Carolina','Virginia','Tennessee','Louisiana','Oregon','Utah','Kentucky','Alabama','Mississippi','South Carolina','Minnesota','Wisconsin','Missouri','Indiana','Oklahoma','Kansas','Iowa','Arkansas','Maryland','Connecticut','New Mexico','Maine','Idaho','Montana','Nebraska','Vermont','New Hampshire','Rhode Island','West Virginia','Delaware','South Dakota','North Dakota','Wyoming'],
    aliases: {},
  },
  {
    id: 'elements',
    text: 'Name a chemical element',
    // Familiar ones first, then the rest in periodic-table order.
    answers: ['Oxygen','Hydrogen','Carbon','Gold','Iron','Helium','Nitrogen','Silver','Copper','Sodium','Calcium','Aluminum','Lead','Uranium','Chlorine','Neon','Platinum','Zinc','Mercury','Potassium','Titanium','Lithium','Sulfur','Magnesium','Plutonium','Silicon','Tin','Nickel','Phosphorus','Fluorine','Iodine','Argon','Radon','Cobalt','Chromium','Tungsten','Arsenic','Radium','Krypton','Xenon','Boron','Beryllium','Scandium','Vanadium','Manganese','Gallium','Germanium','Selenium','Bromine','Rubidium','Strontium','Yttrium','Zirconium','Niobium','Molybdenum','Technetium','Ruthenium','Rhodium','Palladium','Cadmium','Indium','Antimony','Tellurium','Cesium','Barium','Lanthanum','Cerium','Praseodymium','Neodymium','Promethium','Samarium','Europium','Gadolinium','Terbium','Dysprosium','Holmium','Erbium','Thulium','Ytterbium','Lutetium','Hafnium','Tantalum','Rhenium','Osmium','Iridium','Thallium','Bismuth','Polonium','Astatine','Francium','Actinium','Thorium','Protactinium','Neptunium','Americium','Curium','Berkelium','Californium','Einsteinium','Fermium','Mendelevium','Nobelium','Lawrencium','Rutherfordium','Dubnium','Seaborgium','Bohrium','Hassium','Meitnerium','Darmstadtium','Roentgenium','Copernicium','Nihonium','Flerovium','Moscovium','Livermorium','Tennessine','Oganesson'],
    aliases: { 'aluminium': 'Aluminum', 'sulphur': 'Sulfur', 'caesium': 'Cesium' },
  },
  {
    id: 'presidents',
    text: 'Name a U.S. president',
    answers: ['Washington','Lincoln','Obama','Trump','Biden','Kennedy','Roosevelt','Reagan','Bush','Clinton','Jefferson','Nixon','Carter','Adams','Eisenhower','Truman','Johnson','Grant','Jackson','Madison','Monroe','Wilson','Ford','Hoover','Taft','McKinley','Coolidge','Polk','Harding','Cleveland','Van Buren','Tyler','Harrison','Pierce','Buchanan','Fillmore','Taylor','Hayes','Garfield','Arthur'],
    aliases: { 'jfk': 'Kennedy', 'fdr': 'Roosevelt', 'lbj': 'Johnson', 'ike': 'Eisenhower', 'teddy': 'Roosevelt', 'dubya': 'Bush' },
    lastWord: true,
  },
  {
    id: 'fruits',
    text: 'Name a fruit',
    answers: ['Apple','Banana','Orange','Strawberry','Grape','Mango','Pineapple','Watermelon','Peach','Pear','Cherry','Blueberry','Kiwi','Lemon','Raspberry','Lime','Plum','Coconut','Cantaloupe','Grapefruit','Pomegranate','Papaya','Apricot','Blackberry','Avocado','Nectarine','Fig','Honeydew','Tangerine','Cranberry','Guava','Dragon Fruit','Passion Fruit','Lychee','Persimmon','Date','Clementine','Mandarin','Star Fruit','Jackfruit','Durian','Kumquat','Tomato','Plantain','Olive','Gooseberry','Mulberry','Elderberry','Quince','Rambutan','Mangosteen','Longan','Loquat','Soursop','Cherimoya','Feijoa','Yuzu','Tamarind','Boysenberry','Huckleberry','Ackee','Salak','Jabuticaba','Pawpaw','Medlar'],
    aliases: { 'kiwifruit': 'Kiwi', 'dragonfruit': 'Dragon Fruit', 'pitaya': 'Dragon Fruit', 'passionfruit': 'Passion Fruit', 'starfruit': 'Star Fruit', 'carambola': 'Star Fruit', 'litchi': 'Lychee', 'lichee': 'Lychee', 'rockmelon': 'Cantaloupe', 'melon': 'Cantaloupe', 'honeydew melon': 'Honeydew', 'guanabana': 'Soursop', 'snake fruit': 'Salak' },
  },
  {
    id: 'nfl',
    text: 'Name an NFL team',
    answers: ['Dallas Cowboys','New England Patriots','Green Bay Packers','Kansas City Chiefs','Pittsburgh Steelers','San Francisco 49ers','Philadelphia Eagles','Chicago Bears','New York Giants','Denver Broncos','Las Vegas Raiders','Seattle Seahawks','Miami Dolphins','Buffalo Bills','Baltimore Ravens','New York Jets','Los Angeles Rams','Detroit Lions','Minnesota Vikings','New Orleans Saints','Cleveland Browns','Cincinnati Bengals','Tampa Bay Buccaneers','Atlanta Falcons','Los Angeles Chargers','Indianapolis Colts','Washington Commanders','Houston Texans','Tennessee Titans','Arizona Cardinals','Carolina Panthers','Jacksonville Jaguars'],
    aliases: { 'niners': 'San Francisco 49ers', 'bucs': 'Tampa Bay Buccaneers', 'pats': 'New England Patriots', 'jags': 'Jacksonville Jaguars', 'dallas': 'Dallas Cowboys', 'green bay': 'Green Bay Packers', 'kansas city': 'Kansas City Chiefs', 'pittsburgh': 'Pittsburgh Steelers', 'san francisco': 'San Francisco 49ers', 'philadelphia': 'Philadelphia Eagles', 'chicago': 'Chicago Bears', 'denver': 'Denver Broncos', 'las vegas': 'Las Vegas Raiders', 'seattle': 'Seattle Seahawks', 'miami': 'Miami Dolphins', 'buffalo': 'Buffalo Bills', 'baltimore': 'Baltimore Ravens', 'detroit': 'Detroit Lions', 'minnesota': 'Minnesota Vikings', 'new orleans': 'New Orleans Saints', 'cleveland': 'Cleveland Browns', 'cincinnati': 'Cincinnati Bengals', 'tampa bay': 'Tampa Bay Buccaneers', 'atlanta': 'Atlanta Falcons', 'indianapolis': 'Indianapolis Colts', 'washington': 'Washington Commanders', 'houston': 'Houston Texans', 'tennessee': 'Tennessee Titans', 'arizona': 'Arizona Cardinals', 'carolina': 'Carolina Panthers', 'jacksonville': 'Jacksonville Jaguars', 'new england': 'New England Patriots' },
    // Nicknames alone ("Chiefs") also count.
    nicknames: true,
  },
];
