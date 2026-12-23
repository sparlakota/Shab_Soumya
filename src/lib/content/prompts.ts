const split = (text: string) => text.split(";").map((s) => s.trim());

// ---------- Draw Together: things both of us can actually draw ----------
export const DRAW_SAME = split(
  "A cup of chai;Our dream house (just the outside);A plate of your favourite food;A sleepy cat;A sunset at the beach;A birthday cake;An umbrella in the rain;A hot air balloon;A happy cactus;The two of us as stick figures;A pizza with our toppings;A little boat;A tree with a swing;A bicycle for two;An ice cream cone;A rocket ship;A fish in a bowl;A cosy bed;A flower for me;A mountain with a flag;A snowman;A car for our road trip;A bunch of balloons;A moon and stars;A campfire;A butterfly;A house plant;A pair of glasses;A penguin in a scarf;A rainbow;A lighthouse;A donut;A teddy bear;A guitar;A turtle;A heart with something inside it;Your morning face;My hairstyle;A love letter;A picnic blanket"
);
export const DRAW_WORDS = split(
  "cat;dog;fish;sun;moon;star;tree;house;car;boat;cake;pizza;heart;flower;apple;banana;ice cream;umbrella;balloon;kite;snowman;cup;book;phone;clock;glasses;hat;shoe;key;bed;chair;lamp;cactus;mountain;rainbow;cloud;rocket;butterfly;snail;turtle;penguin;duck;elephant;giraffe;pig;rabbit;spider;octopus;whale;crown;ring;candle;guitar;ladder;bridge;tent;bicycle;train;plane;donut;egg;carrot;mushroom;leaf;bee;ghost"
);

// ---------- Two Truths & a Lie: idea starters ----------
export const TRUTH_IDEAS = split(
  "Something that happened to me at school;A food I secretly dislike;A place I've been;Something I did before we met;A childhood fear;A talent you haven't seen;Something embarrassing from work;A celebrity I once saw;The first thing I ever bought with my own money;A time I got in trouble;A weird thing I believed as a kid;Something I almost did;A secret habit;The longest I've stayed awake;A thing I thought when I first saw you;A song I know all the words to;An injury I've had;A lie I told my parents"
);

// ---------- Truth or Dare ----------
export type Level = "cute" | "funny" | "deep" | "flirty" | "bold";
export const LEVELS: Level[] = ["cute", "funny", "deep", "flirty", "bold"];

export const TRUTHS: Record<Level, string[]> = {
  cute: split(
    "What's a small thing I do that makes you smile?;What's your favourite memory of us?;When did you first realise you liked me?;What song reminds you of me?;What's the nicest thing I've done for you?;What do you tell your friends about me?;Which photo of us do you love most, and why?;What's your favourite thing about our calls?;What do I do that feels like home?;What nickname suits me best?;What's one date you'd love to repeat?;What did you think of me the first day?;What's something of mine you'd happily steal?;When did you last miss me badly?;What's your favourite thing about my face?"
  ),
  funny: split(
    "What's the most ridiculous thing you've done to get my attention?;What habit of mine do you secretly find hilarious?;What's the weirdest thing you've searched online?;Have you ever pretended to listen to me? When?;What's your most embarrassing moment this year?;What's the worst gift you've ever received?;Who do you stalk on social media?;What do you do when nobody's watching?;What's the longest you've gone without a bath?;Which of my outfits confused you?;What's a lie you told me that was completely pointless?;What animal am I when I'm hungry?;What's the silliest thing that made you cry?"
  ),
  deep: split(
    "What's something you've never told me because it felt too vulnerable?;What do you need from me on your hardest days?;What's your biggest fear about the future?;When do you feel most loved by me?;What's something you're still healing from?;What does a good life look like to you in ten years?;What do you wish I understood better?;What are you proudest of that nobody noticed?;When have you felt distant from me, and why?;What would you change about how we argue?;What has being with me taught you?;What do you worry I think about you?;Which part of your childhood still shapes you?;What promise do you want us to make?"
  ),
  flirty: split(
    "What was your first genuinely attracted-to-me moment?;What do you find irresistible about me?;What do I wear that drives you crazy?;What's your favourite way to be kissed?;What were you thinking the last time you stared at me?;Where on me do your eyes go first?;What's the most attractive thing I say?;Describe the best hug we've had.;What text from me would make you blush?;What's a moment you wanted to kiss me but didn't?;What part of me do you think about when we're apart?"
  ),
  bold: split(
    "What's a fantasy about us you haven't said out loud?;Where would you want to kiss me that we haven't tried?;What's something you want more of from me when we're close?;What's your favourite memory of us alone?;What turns you on that might surprise me?;What would your perfect night with me look like, start to finish?;Have you ever had a dream about me you didn't mention?;What would you like me to take the lead on?"
  ),
};

export const DARES: Record<Level, string[]> = {
  cute: split(
    "Say three things you appreciate about me.;Describe our relationship in exactly three words.;Sing two lines of a song that reminds you of us.;Draw a heart and show it on camera.;Give me a new nickname and use it for the next three turns.;Blow me the most dramatic kiss.;Tell me a two-line bedtime story about us.;Show me the last photo of me in your gallery.;Make a heart with your hands and hold it for ten seconds.;Plan our next date in thirty seconds."
  ),
  funny: split(
    "Do your best impression of me for one minute.;Talk in a news-anchor voice until your next turn.;Make the ugliest face you can for a screenshot.;Describe your last meal as a food critic.;Do ten squats while saying my name.;Speak only in rhymes for two turns.;Show me your best dance move with no music.;Act out how I wake up.;Balance something on your head for a whole turn.;Read your last sent message in a dramatic voice."
  ),
  deep: split(
    "Look at me without talking for thirty seconds.;Tell me one way I've helped you grow.;Say sorry for something small you never apologised for.;Tell me one thing you want us to do differently, kindly.;Share the last thing that made you cry.;Tell me something you've been putting off telling me.;Name one dream of mine and how you'll help.;Tell me what you admire that you never say."
  ),
  flirty: split(
    "Send the cheesiest pick-up line you can think of, out loud.;Describe our perfect night in.;Bite your lip and hold eye contact for ten seconds.;Whisper something sweet close to the mic.;Describe my smile like it's a poem.;Recreate the look you gave me on our first date.;Tell me exactly how you'd greet me if I walked in now.;Wink until I laugh.;Show me how you'd ask me to dance."
  ),
  bold: split(
    "Describe slowly how you'd kiss me right now.;Tell me what you'd do if we had the whole night with no phones.;Say the thing about me you find most tempting.;Promise me one thing for the next time we're alone.;Describe your favourite moment of us being close.;Give me one instruction for our next date night.;Tell me where you'd want my hands first when we meet."
  ),
};

// ---------- Card Game ----------
export const CARDS: Record<string, string[]> = {
  funny: split(
    "What's the weirdest dream you've had about me?;Act out how I react when I'm hungry.;If our relationship were a film title, what is it?;What would my villain origin story be?;Which of us would survive a zombie week? Defend it.;Invent a holiday that only we celebrate.;Sell me to a stranger like a product.;What's the most dramatic thing I do?;Name our future pet, and explain.;What would I be arrested for?;Do a ten-second advert for our love.;What emoji am I today?"
  ),
  deep: split(
    "What's something you've wanted to tell me but never found the right moment?;What does home mean to you?;What are you scared of losing?;What kind of old people will we be?;What do you need more of lately?;What did your family teach you about love, and what will you unlearn?;When did you last feel truly proud of me?;What's a hard truth you've accepted this year?;What do you want to be remembered for?;What makes you feel safe with me?;What's a question you wish I'd ask you?;What are we getting really right?"
  ),
  romantic: split(
    "What's your favourite version of us?;Plan our next date, out loud, right now.;Tell the story of how we began, taking turns line by line.;Which moment would you relive exactly as it was?;Describe our home someday, one room each.;What small ritual should we start?;Where do you want our anniversary to be?;Finish this: I knew you mattered when…;What would you write on a postcard to me?;Name one ordinary day with me you treasure.;What song should play when we see each other next?;Tell me what you love that I think is a flaw."
  ),
  flirty: split(
    "What first made you want to know me?;What's my most attractive habit?;Flirt with me as if we've just met.;What would you wear to make me speechless?;Rate my last compliment and give a better one.;What's your signature move on me?;Describe our first kiss in three words.;What do you miss most about being next to me?;Give me your best one-line proposal for a date.;What look of mine means trouble?"
  ),
  intimate: split(
    "When do you feel closest to me?;What kind of touch calms you fastest?;What's something tender you want more of?;Describe a slow morning with me.;What makes you feel wanted?;Where do you like to be held?;What's your favourite quiet moment we've had?;What should I always do when you're upset?;Tell me how you like to be woken up.;What's a boundary or comfort I should always remember?"
  ),
  wild: split(
    "What's the boldest thing you'd want us to try together?;Describe your ideal spontaneous weekend for us.;If we left tonight with one bag, where to?;What rule would you love to break with me?;What would we do with a free private island for a week?;Pick a new skill we learn badly together.;What's the wildest place you'd kiss me?;Which adventure scares you but you'd do with me?"
  ),
  random: split(
    "Choose our next food adventure.;Pick a song that describes this week.;What did you eat today, ranked?;Teach me one word in another language.;What's one thing on your desk and its story?;If you won a lottery tomorrow, what's purchase number one?;What are you weirdly into right now?;Which app do you delete forever?;Predict one thing that happens to us next year.;Ask me anything."
  ),
  challenge: split(
    "Show your current view on camera.;Give a genuine compliment you don't usually say.;Keep a straight face while I try to make you laugh for thirty seconds.;Name ten things you like about me in thirty seconds.;Find something red and tie it to a memory.;Draw me in twenty seconds.;Hum a song until I guess it.;Speak for one minute about why I'm great, no pauses."
  ),
};

// ---------- Random Challenge: [points, prompt] ----------
export type Challenge = { points: 1 | 2 | 3; seconds?: number; prompt: string };

const challenges = (rows: [1 | 2 | 3, string, number?][]): Challenge[] =>
  rows.map(([points, prompt, seconds]) => ({ points, prompt, seconds }));

export const CHALLENGES: Record<string, Challenge[]> = {
  funny: challenges([[1, "Show the funniest face you can make."], [1, "Describe your day in exactly three words."], [2, "Do an impression of a family member until the other guesses who.", 60], [2, "Say a tongue twister three times fast without slipping."], [3, "Keep talking about potatoes without pausing or repeating yourself.", 60], [1, "Show the oldest thing within reach."], [2, "Laugh like five different people."], [3, "Make the other person laugh without using words.", 45]]),
  creative: challenges([[2, "Write a two-line poem about us.", 90], [2, "Find something that reminds you of the other person and explain it.", 45], [3, "Make up a song with both your names in it.", 90], [1, "Name our couple like a celebrity pair."], [2, "Build a tiny sculpture from what's on your desk.", 90], [3, "Tell a story using three words the other picks.", 120], [1, "Draw a logo for us."]]),
  romantic: challenges([[1, "Tell them one thing you're grateful for today."], [2, "Recreate the face you made when you first saw them."], [2, "Describe their voice without using the word 'nice'."], [3, "Give a thirty-second wedding toast about them.", 30], [1, "Say something you love about them that starts with each of your initials."], [3, "Plan a whole date under a tiny budget.", 90], [2, "Sing one romantic line with full commitment."]]),
  competitive: challenges([[2, "Name five movies before the timer ends.", 20], [2, "Name ten Indian dishes.", 30], [1, "Who can find a spoon first?", 30], [3, "Staring contest. First to blink loses."], [2, "Name eight countries starting with S, I or M.", 45], [1, "Fastest to show something blue wins.", 20], [3, "Rock, paper, scissors, best of five."], [2, "Take turns naming songs with 'love' in the title until someone stalls."]]),
  flirty: challenges([[1, "Send the look you save only for them."], [2, "Compliment three things about them without repeating a word."], [3, "Flirt in a language you barely speak.", 45], [2, "Describe them as if they're a perfume advert."], [1, "Say their name in your softest voice."], [3, "Make them blush.", 60], [2, "Tell them your favourite thing they've ever worn."]]),
  wild: challenges([[2, "Dance like you're at a concert.", 30], [3, "Shout one thing you love about them out of the window."], [2, "Wear the silliest thing you can find until your next turn.", 60], [3, "Let the other person choose your next profile photo pose."], [1, "Do your best catwalk."], [2, "Speak in a dramatic film-hero voice for one full turn."], [3, "Hold a plank while telling them why you like them.", 30]]),
  random: challenges([[1, "Share the last song you listened to and why."], [1, "Do ten jumping jacks.", 30], [2, "Teach the other person something in one minute.", 60], [1, "Show your most recent screenshot."], [2, "Guess what the other ate today."], [2, "Find an object older than your relationship.", 60], [3, "Recite something you learned by heart as a child."]]),
};
