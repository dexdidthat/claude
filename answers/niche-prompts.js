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
  {
    id: 'nba',
    text: 'Name an NBA team',
    answers: ['Los Angeles Lakers','Boston Celtics','Chicago Bulls','Golden State Warriors','Miami Heat','New York Knicks','Brooklyn Nets','San Antonio Spurs','Cleveland Cavaliers','Dallas Mavericks','Philadelphia 76ers','Houston Rockets','Los Angeles Clippers','Phoenix Suns','Denver Nuggets','Milwaukee Bucks','Toronto Raptors','Detroit Pistons','Atlanta Hawks','Oklahoma City Thunder','Orlando Magic','Utah Jazz','Portland Trail Blazers','Indiana Pacers','Minnesota Timberwolves','Sacramento Kings','Memphis Grizzlies','New Orleans Pelicans','Washington Wizards','Charlotte Hornets'],
    aliases: { 'sixers': 'Philadelphia 76ers', '76ers': 'Philadelphia 76ers', 'cavs': 'Cleveland Cavaliers', 'mavs': 'Dallas Mavericks', 'blazers': 'Portland Trail Blazers', 'trail blazers': 'Portland Trail Blazers', 'wolves': 'Minnesota Timberwolves', 'okc': 'Oklahoma City Thunder', 'dubs': 'Golden State Warriors', 'pels': 'New Orleans Pelicans' },
    nicknames: true,
  },
  {
    id: 'dogs',
    text: 'Name a dog breed',
    answers: ['Labrador Retriever','Golden Retriever','German Shepherd','Poodle','Bulldog','Beagle','Chihuahua','Pit Bull','Husky','Pug','Dachshund','Rottweiler','Boxer','Corgi','Shih Tzu','Great Dane','Yorkshire Terrier','Doberman','French Bulldog','Border Collie','Pomeranian','Maltese','Australian Shepherd','Dalmatian','Bernese Mountain Dog','Saint Bernard','Cocker Spaniel','Greyhound','Mastiff','Bichon Frise','Jack Russell Terrier','Shiba Inu','Akita','Newfoundland','Bloodhound','Basset Hound','Chow Chow','Cavalier King Charles Spaniel','Weimaraner','Pekingese','Samoyed','Schnauzer','Bull Terrier','Boston Terrier','Shar Pei','Whippet','Vizsla','Rhodesian Ridgeback','Irish Wolfhound','Afghan Hound','Malamute','Papillon','Basenji','Bullmastiff','Old English Sheepdog','Scottish Terrier','West Highland Terrier','Lhasa Apso','Keeshond','Leonberger','Borzoi','Saluki','Puli','Komondor','Xoloitzcuintli','Bedlington Terrier','Dandie Dinmont Terrier','Otterhound','Lagotto Romagnolo','Norwegian Lundehund'],
    aliases: { 'lab': 'Labrador Retriever', 'labrador': 'Labrador Retriever', 'golden': 'Golden Retriever', 'gsd': 'German Shepherd', 'siberian husky': 'Husky', 'wiener dog': 'Dachshund', 'sausage dog': 'Dachshund', 'yorkie': 'Yorkshire Terrier', 'doberman pinscher': 'Doberman', 'frenchie': 'French Bulldog', 'pembroke welsh corgi': 'Corgi', 'pitbull': 'Pit Bull', 'american pit bull terrier': 'Pit Bull', 'aussie': 'Australian Shepherd', 'st bernard': 'Saint Bernard', 'jack russell': 'Jack Russell Terrier', 'alaskan malamute': 'Malamute', 'westie': 'West Highland Terrier', 'cavalier': 'Cavalier King Charles Spaniel', 'xolo': 'Xoloitzcuintli', 'mexican hairless': 'Xoloitzcuintli' },
  },
  {
    id: 'veg',
    text: 'Name a vegetable',
    answers: ['Carrot','Broccoli','Potato','Lettuce','Tomato','Onion','Corn','Cucumber','Spinach','Celery','Pepper','Peas','Green Beans','Cabbage','Cauliflower','Asparagus','Zucchini','Mushroom','Garlic','Sweet Potato','Kale','Brussels Sprouts','Eggplant','Beet','Radish','Pumpkin','Squash','Artichoke','Avocado','Okra','Leek','Turnip','Bok Choy','Arugula','Parsnip','Rutabaga','Collard Greens','Swiss Chard','Fennel','Kohlrabi','Jicama','Watercress','Endive','Radicchio','Shallot','Edamame','Daikon','Celeriac','Salsify','Romanesco','Fiddlehead','Sunchoke','Taro','Cassava','Chayote','Bitter Melon','Lotus Root','Mizuna','Samphire','Burdock'],
    aliases: { 'carrots': 'Carrot', 'potatoes': 'Potato', 'tomatoes': 'Tomato', 'bell pepper': 'Pepper', 'green pepper': 'Pepper', 'pea': 'Peas', 'green bean': 'Green Beans', 'courgette': 'Zucchini', 'aubergine': 'Eggplant', 'beetroot': 'Beet', 'yam': 'Sweet Potato', 'brussel sprouts': 'Brussels Sprouts', 'brussels sprout': 'Brussels Sprouts', 'rocket': 'Arugula', 'chard': 'Swiss Chard', 'collards': 'Collard Greens', 'jerusalem artichoke': 'Sunchoke', 'yuca': 'Cassava', 'yucca': 'Cassava', 'bitter gourd': 'Bitter Melon', 'celery root': 'Celeriac', 'pak choi': 'Bok Choy', 'swede': 'Rutabaga' },
  },
  {
    id: 'cars',
    text: 'Name a car brand',
    answers: ['Toyota','Ford','Honda','Chevrolet','BMW','Tesla','Mercedes-Benz','Nissan','Jeep','Dodge','Audi','Volkswagen','Hyundai','Kia','Subaru','Lexus','Ferrari','Porsche','Lamborghini','Mazda','GMC','Cadillac','Chrysler','Buick','Volvo','Ram','Lincoln','Acura','Infiniti','Mitsubishi','Land Rover','Jaguar','Bentley','Rolls-Royce','Maserati','Mini','Fiat','Aston Martin','Bugatti','Alfa Romeo','Genesis','Pontiac','Saturn','Hummer','McLaren','Lotus','Rivian','Lucid','Polestar','Peugeot','Renault','Citroën','Skoda','Seat','Suzuki','Saab','Oldsmobile','Plymouth','DeLorean','Koenigsegg','Pagani','Lada','Tata','Daihatsu','Isuzu','Scion','Mercury','AMC','Studebaker','Packard','Trabant'],
    aliases: { 'chevy': 'Chevrolet', 'merc': 'Mercedes-Benz', 'mercedes': 'Mercedes-Benz', 'benz': 'Mercedes-Benz', 'vw': 'Volkswagen', 'range rover': 'Land Rover', 'lambo': 'Lamborghini', 'rolls royce': 'Rolls-Royce', 'citroen': 'Citroën', 'mini cooper': 'Mini' },
  },
  {
    id: 'capitals',
    text: 'Name a U.S. state capital',
    answers: ['Austin','Sacramento','Boston','Atlanta','Denver','Nashville','Phoenix','Honolulu','Albany','Tallahassee','Columbus','Indianapolis','Salt Lake City','Springfield','Richmond','Raleigh','Lansing','Baton Rouge','Oklahoma City','Little Rock','Madison','Saint Paul','Santa Fe','Boise','Hartford','Providence','Annapolis','Harrisburg','Trenton','Columbia','Jackson','Montgomery','Frankfort','Des Moines','Lincoln','Topeka','Jefferson City','Cheyenne','Helena','Bismarck','Pierre','Juneau','Olympia','Salem','Carson City','Dover','Concord','Augusta','Montpelier','Charleston'],
    aliases: { 'st paul': 'Saint Paul', 'st. paul': 'Saint Paul' },
  },
  {
    id: 'americas',
    text: 'Name a country in North or South America',
    answers: ['United States','Mexico','Canada','Brazil','Argentina','Colombia','Peru','Chile','Cuba','Venezuela','Jamaica','Ecuador','Bolivia','Costa Rica','Puerto Rico','Panama','Dominican Republic','Haiti','Uruguay','Paraguay','Guatemala','Honduras','El Salvador','Nicaragua','Bahamas','Belize','Trinidad and Tobago','Barbados','Guyana','Suriname','Grenada','Saint Lucia','Antigua and Barbuda','Dominica','Saint Vincent and the Grenadines','Saint Kitts and Nevis'],
    aliases: { 'usa': 'United States', 'us': 'United States', 'america': 'United States', 'united states of america': 'United States', 'the bahamas': 'Bahamas', 'trinidad': 'Trinidad and Tobago', 'antigua': 'Antigua and Barbuda', 'st lucia': 'Saint Lucia', 'st kitts': 'Saint Kitts and Nevis', 'saint kitts': 'Saint Kitts and Nevis', 'st vincent': 'Saint Vincent and the Grenadines', 'saint vincent': 'Saint Vincent and the Grenadines', 'dr': 'Dominican Republic' },
  },
  {
    id: 'instruments',
    text: 'Name a musical instrument',
    answers: ['Guitar','Piano','Drums','Violin','Trumpet','Flute','Saxophone','Bass','Clarinet','Cello','Harmonica','Ukulele','Harp','Trombone','Keyboard','Tuba','Banjo','Xylophone','Tambourine','Accordion','Oboe','French Horn','Viola','Bagpipes','Recorder','Triangle','Organ','Mandolin','Cymbals','Bongos','Maracas','Synthesizer','Kazoo','Double Bass','Bassoon','Harpsichord','Piccolo','Marimba','Glockenspiel','Sitar','Didgeridoo','Steel Drum','Cowbell','Castanets','Lute','Bugle','Euphonium','Celesta','Theremin','Hurdy-Gurdy','Zither','Dulcimer','Bouzouki','Balalaika','Kalimba','Shamisen','Erhu','Ocarina','Hang Drum','Sousaphone','Contrabassoon','Djembe','Tabla','Koto','Pan Flute','Melodica','Washboard'],
    aliases: { 'drum': 'Drums', 'drum set': 'Drums', 'sax': 'Saxophone', 'bass guitar': 'Bass', 'uke': 'Ukulele', 'horn': 'French Horn', 'upright bass': 'Double Bass', 'steel pan': 'Steel Drum', 'handpan': 'Hang Drum', 'thumb piano': 'Kalimba', 'panpipes': 'Pan Flute', 'synth': 'Synthesizer' },
  },
  {
    id: 'bones',
    text: 'Name a bone in the human body',
    answers: ['Skull','Femur','Rib','Spine','Tibia','Humerus','Pelvis','Fibula','Collarbone','Radius','Ulna','Jaw','Kneecap','Sternum','Shoulder Blade','Tailbone','Vertebra','Hip Bone','Cranium','Mandible','Clavicle','Patella','Scapula','Phalanges','Metacarpals','Metatarsals','Coccyx','Sacrum','Maxilla','Carpals','Tarsals','Talus','Calcaneus','Hyoid','Stapes','Incus','Malleus','Zygomatic','Sphenoid','Ethmoid','Occipital','Parietal','Temporal','Frontal','Nasal','Lacrimal','Vomer','Palatine','Scaphoid','Lunate','Pisiform','Hamate','Capitate','Trapezium','Trapezoid','Triquetrum','Cuboid','Navicular','Cuneiform','Atlas','Axis','Ilium','Ischium','Pubis'],
    aliases: { 'backbone': 'Spine', 'thigh bone': 'Femur', 'shin bone': 'Tibia', 'shinbone': 'Tibia', 'knee cap': 'Kneecap', 'breastbone': 'Sternum', 'jawbone': 'Jaw', 'jaw bone': 'Jaw', 'heel bone': 'Calcaneus', 'cheekbone': 'Zygomatic', 'cheek bone': 'Zygomatic', 'ribs': 'Rib', 'vertebrae': 'Vertebra', 'funny bone': 'Humerus', 'hammer': 'Malleus', 'anvil': 'Incus', 'stirrup': 'Stapes', 'ankle bone': 'Talus', 'finger bones': 'Phalanges', 'toe bones': 'Phalanges', 'phalanx': 'Phalanges' },
  },
  {
    id: 'shakespeare',
    text: 'Name a Shakespeare play',
    answers: ['Romeo and Juliet','Hamlet','Macbeth','Othello','King Lear','A Midsummer Night\'s Dream','Julius Caesar','The Tempest','Much Ado About Nothing','Twelfth Night','The Merchant of Venice','The Taming of the Shrew','As You Like It','Richard III','Antony and Cleopatra','Henry V','The Comedy of Errors','The Winter\'s Tale','Henry IV, Part 1','Measure for Measure','Coriolanus','Titus Andronicus','All\'s Well That Ends Well','Richard II','Troilus and Cressida','The Merry Wives of Windsor','Love\'s Labour\'s Lost','Two Gentlemen of Verona','Cymbeline','Pericles','Timon of Athens','King John','Henry VIII','Henry VI, Part 1','Henry IV, Part 2','Henry VI, Part 2','Henry VI, Part 3','The Two Noble Kinsmen'],
    aliases: { 'midsummer nights dream': 'A Midsummer Night\'s Dream', 'a midsummer nights dream': 'A Midsummer Night\'s Dream', 'merchant of venice': 'The Merchant of Venice', 'taming of the shrew': 'The Taming of the Shrew', 'the tempest': 'The Tempest', 'tempest': 'The Tempest', 'winters tale': 'The Winter\'s Tale', 'comedy of errors': 'The Comedy of Errors', 'henry iv': 'Henry IV, Part 1', 'henry 4': 'Henry IV, Part 1', 'henry 5': 'Henry V', 'richard 3': 'Richard III', 'richard 2': 'Richard II', 'henry vi': 'Henry VI, Part 1', 'henry 6': 'Henry VI, Part 1', 'henry 8': 'Henry VIII', 'merry wives of windsor': 'The Merry Wives of Windsor', 'loves labours lost': 'Love\'s Labour\'s Lost', 'two gentlemen': 'Two Gentlemen of Verona', 'the two gentlemen of verona': 'Two Gentlemen of Verona', 'alls well': 'All\'s Well That Ends Well', 'two noble kinsmen': 'The Two Noble Kinsmen' },
  },
  {
    id: 'disney',
    text: 'Name a Disney or Pixar animated movie',
    answers: ['Frozen','The Lion King','Toy Story','Aladdin','Moana','Finding Nemo','Cinderella','The Little Mermaid','Beauty and the Beast','Snow White and the Seven Dwarfs','Encanto','Tangled','Cars','Up','Coco','Inside Out','Monsters, Inc.','The Incredibles','Zootopia','Mulan','Pinocchio','Bambi','Dumbo','Peter Pan','Ratatouille','WALL-E','Lilo & Stitch','Sleeping Beauty','Lady and the Tramp','Pocahontas','Hercules','Tarzan','The Jungle Book','101 Dalmatians','Big Hero 6','Wreck-It Ralph','Bolt','A Bug\'s Life','Brave','Soul','Luca','Turning Red','The Princess and the Frog','Fantasia','Alice in Wonderland','The Hunchback of Notre Dame','Robin Hood','The Aristocats','The Emperor\'s New Groove','Atlantis: The Lost Empire','Treasure Planet','Chicken Little','Meet the Robinsons','Home on the Range','Brother Bear','The Rescuers','Oliver & Company','The Fox and the Hound','The Black Cauldron','The Sword in the Stone','Raya and the Last Dragon','Wish','Strange World','Elemental','Onward','The Great Mouse Detective','Dinosaur','Lightyear','The Good Dinosaur','Fantasia 2000'],
    aliases: { 'snow white': 'Snow White and the Seven Dwarfs', 'monsters inc': 'Monsters, Inc.', 'incredibles': 'The Incredibles', 'little mermaid': 'The Little Mermaid', 'lion king': 'The Lion King', 'jungle book': 'The Jungle Book', 'walle': 'WALL-E', 'wall e': 'WALL-E', 'lilo and stitch': 'Lilo & Stitch', 'one hundred and one dalmatians': '101 Dalmatians', 'a bugs life': 'A Bug\'s Life', 'bugs life': 'A Bug\'s Life', 'princess and the frog': 'The Princess and the Frog', 'hunchback of notre dame': 'The Hunchback of Notre Dame', 'emperors new groove': 'The Emperor\'s New Groove', 'atlantis': 'Atlantis: The Lost Empire', 'aristocats': 'The Aristocats', 'oliver and company': 'Oliver & Company', 'fox and the hound': 'The Fox and the Hound', 'black cauldron': 'The Black Cauldron', 'sword in the stone': 'The Sword in the Stone', 'raya': 'Raya and the Last Dragon', 'the rescuers': 'The Rescuers', 'rescuers': 'The Rescuers', 'great mouse detective': 'The Great Mouse Detective', 'good dinosaur': 'The Good Dinosaur' },
  },
];
