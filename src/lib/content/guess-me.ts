// Each line: question|option|option|option|option
const BANK: Record<string, string> = {
  travel: `My ideal holiday pace is…|Packed all day|One thing a day|Do nothing|Totally unplanned
On a flight I…|Sleep|Watch films|Stare out the window|Chat nonstop
The thing I'd forget to pack is…|Charger|Toothbrush|Socks|Nothing, I'm a list person
My dream stay is…|Treehouse|Beach villa|Snow cabin|City penthouse
When we get lost I…|Panic|Ask someone|Trust the map|Enjoy it
My holiday photo style is…|Hundreds of selfies|Scenery only|Candid of you|I forget to take any
First thing I do in a new city is…|Find food|See the famous spot|Walk randomly|Nap
The trip I'd pick tomorrow is…|Japan|Switzerland|Bali|Iceland
My souvenir is usually…|A magnet|Food|Clothes|Nothing
Best way to see a place is…|On foot|Scooter|Train|Guided tour`,
  relationship: `When I'm upset I want you to…|Hug me|Give me space|Listen quietly|Make me laugh
The gift I'd love most is…|Something handmade|Something I've been wanting|A surprise trip|A long letter
I feel most loved when you…|Text first|Remember small things|Make time|Say it out loud
After an argument I usually…|Talk immediately|Go quiet|Joke it off|Write it out
Our best date would be…|Long drive|Home cooking|Fancy dinner|Street food crawl
What I miss most when apart is…|Your voice|Your hugs|Your smell|Just sitting together
I get jealous when…|You're busy|You're chatting with someone|Plans change|I rarely do
The thing I'd fix first about me is…|Temper|Overthinking|Laziness|Being too quiet
My love language is…|Words|Touch|Time|Acts of care
In ten years I picture us…|In our own home|Travelling|With a family|Building something together`,
  intimacy: `The kiss I like best is…|Slow and long|Quick and surprising|On the forehead|On the neck
I'm most in the mood…|Late night|Early morning|After a date|Randomly
What gets me first is…|A look|A touch|A voice|A compliment
I like to be…|The big spoon|The little spoon|Face to face|Sprawled out
My favourite thing for you to wear is…|Something formal|Your comfiest tee|Traditional wear|Surprise me
When we're close I prefer…|Talking|Quiet|Laughing|Music
A perfect night in ends with…|Falling asleep tangled|Deep talk|Lots of kissing|A film we never finish
The compliment that melts me is about…|My eyes|My smile|How I hold you|How I smell
I want more…|Cuddles|Flirting|Surprises|Slow time
Public affection for me is…|Yes please|Holding hands only|Quick and sneaky|Save it for later`,
  deep: `What scares me most is…|Losing people|Failing|Being misunderstood|Wasting time
I'd rather be remembered as…|Kind|Brilliant|Brave|Fun
When life gets heavy I…|Work harder|Withdraw|Talk it out|Sleep it off
The thing I value most is…|Honesty|Loyalty|Freedom|Peace
If money didn't matter I would…|Travel|Create things|Help people|Rest
I think people change…|Always|Only if they want to|Rarely|Only after pain
My biggest strength is…|Patience|Drive|Empathy|Humour
I regret more often…|Things I said|Things I didn't say|Things I did|Things I put off
Success to me looks like…|Money and security|Time freedom|Recognition|A happy home
I'd want to know…|My future|Others' thoughts|The meaning of it all|Nothing, let it surprise me`,
  food: `My comfort food is…|Biryani|Maggi|Dosa|Ice cream
At a restaurant I…|Order the usual|Try something new|Ask you to choose|Read the whole menu twice
My spice level is…|Mild|Medium|Hot|Bring the fire
The dessert I'd never refuse is…|Chocolate anything|Gulab jamun|Cheesecake|Kulfi
When hungry I become…|Grumpy|Quiet|Dramatic|Perfectly fine
My breakfast is usually…|South Indian|Toast or cereal|Just chai or coffee|Skipped
I'd cook for you…|Pasta|Curry and rice|Eggs|I'd order in
At a buffet I start with…|Starters|Mains|Dessert|Salad
My drink of choice is…|Chai|Coffee|Juice|Soda
Sharing food, I…|Happily share|Share one bite|Steal yours|Guard my plate`,
  childhood: `As a child I was…|The quiet one|The troublemaker|The topper|The entertainer
My favourite school subject was…|Maths|Science|Languages|Lunch break
I was most scared of…|The dark|Exams|Dogs|My parents' silence
Summer holidays meant…|Cousins|TV all day|Playing outside|Classes
My dream job back then was…|Doctor|Pilot|Teacher|Film star
When in trouble I…|Cried|Lied badly|Hid|Argued
My favourite thing to watch was…|Cartoons|Cricket|Movies|Game shows
I'd spend pocket money on…|Snacks|Toys|Saving it|Stationery
My childhood bedtime was…|Early and strict|Late with TV|Whenever I dropped|Under the blanket with a torch
At school functions I…|Performed|Watched|Organised|Skipped
My report card usually made my parents…|Proud|Worried|Say "you can do better"|Compare me with a cousin
The food I refused as a kid was…|Bitter gourd|Brinjal|Milk|Nothing, I ate it all
My favourite outdoor game was…|Cricket|Hide and seek|Badminton|Cycling
On my birthday I wanted…|A big party|New clothes|A special meal|One great toy
I got my way by…|Crying|Charming|Negotiating|Asking the other parent
With siblings or cousins I was…|The boss|The follower|The peacemaker|The tattletale
My first crush was on…|A classmate|A film star|A teacher|Nobody
Rainy days meant…|Paper boats|Hot snacks|Indoor games|Sleeping
I collected…|Cards|Stickers|Coins or stamps|Nothing
The thing I miss most is…|No responsibilities|School friends|Home food|Long holidays`,
  funny: `In a zombie movie I…|Die first|Lead the group|Hide with snacks|Become a zombie
My most likely crime is…|Stealing fries|Blanket theft|Napping at work|Talking too much
If I were famous it'd be for…|A meme|Singing badly|Genius|An accident
My phone battery lives at…|100 always|Comfortably half|Under 20|Dead
My dance style is…|Wedding uncle|Smooth|One move on repeat|I don't dance
When a lizard appears I…|Scream|Freeze|Deal with it|Move house
My alarm routine is…|Up on the first|Snooze five times|No alarm needed|Turn it off and sleep
I laugh hardest at…|Bad puns|People falling|My own jokes|Your reactions
In a group photo I'm…|Posing properly|Making a face|Half hidden|Taking it
My superpower would secretly be for…|Skipping queues|Reading your mind|Endless sleep|Free food
When I trip in public I…|Laugh|Pretend nothing happened|Look for the culprit|Run
My typing style is…|Full sentences|Lowercase chaos|Voice notes|Only emojis
The thing I lose most is…|Keys|Charger|My temper|The remote
If I ran a shop it'd sell…|Snacks|Plants|Books|Random junk
My cooking disaster would be…|Burnt rice|Too much salt|Exploding cooker|Smoke alarm
In a horror film I…|Scream|Cover my eyes|Laugh|Refuse to watch
My bargaining skill is…|Ruthless|Polite|I pay full price|I send you
When a song I love plays I…|Sing loudly|Dance|Hum quietly|Get emotional
My weekend hobby is secretly…|Scrolling|Napping|Reorganising|Snacking
If I were an animal I'd be…|A cat|A golden retriever|A sloth|A monkey`,
  future: `Our home should have…|A big kitchen|A balcony garden|A cosy library|A home theatre
We should live in…|A big Indian city|A quiet town|Abroad|By the sea
Our first pet will be…|A dog|A cat|Fish|No pets
On Sundays we'll…|Sleep in|Cook together|Go out|Visit family
The thing we should save for first is…|A house|A big trip|A car|Security fund
Our anniversary tradition will be…|A new place|The same place|Letters|A photo in the same pose
When we're old we'll…|Still travel|Garden and gossip|Play cards|Bicker lovingly
The chore I'll take is…|Cooking|Dishes|Laundry|Bills
Our bedroom should feel…|Cosy and warm|Bright and airy|Minimal|Full of memories
The holiday we'll take every year is…|Beach|Mountains|A new country|Home to family
Festivals at our place will be…|Big and loud|Just us|With family|With friends
Money decisions will be made by…|Both equally|Whoever's better at it|Me|You
Our first big purchase will be…|A sofa|A TV|A bed|A car
In five years I want us to be…|Settled|Adventuring|Career-focused|Starting a family
Our home will smell of…|Coffee|Incense|Home cooking|Fresh flowers
Date nights after marriage should be…|Weekly|Monthly|Spontaneous|Every night is one
The room I'd design is…|Kitchen|Bedroom|Balcony|Study
Our car's playlist will be chosen by…|Me|You|Turns|Whoever's driving
The habit we should start is…|Morning walks|Cooking together|Phone-free dinners|Weekly check-ins
We'll celebrate small wins with…|Sweets|A dinner out|A dance|A long hug`,
};

export const GUESS_CATEGORIES = [
  { value: "travel", label: "Travel" },
  { value: "relationship", label: "Relationship" },
  { value: "intimacy", label: "Intimacy" },
  { value: "deep", label: "Deep & Philosophy" },
  { value: "food", label: "Food" },
  { value: "childhood", label: "Childhood" },
  { value: "funny", label: "Funny" },
  { value: "future", label: "Our Future" },
];

export const guessQuestions = (category: string) =>
  (BANK[category] ?? "").split("\n").map((line) => {
    const [prompt, ...options] = line.split("|");
    return { prompt, options };
  });
