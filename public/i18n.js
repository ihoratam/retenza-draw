// Interface language for players: English / Russian / Ukrainian. The English text is the key.
(function () {
  const D = {
    // common
    'Loading…': ['Загрузка…', 'Завантаження…'],
    'Name Surname': ['Имя Фамилия', 'Ім’я Прізвище'],
    'Telegram (optional)': ['Telegram (необязательно)', 'Telegram (необов’язково)'],
    'Enter your name and surname': ['Введите имя и фамилию', 'Введіть ім’я та прізвище'],
    'Start': ['Начать', 'Почати'],
    'Session expired': ['Сессия устарела', 'Сесія застаріла'],
    'Something went wrong': ['Что-то пошло не так', 'Щось пішло не так'],
    'Music on/off': ['Музыка вкл/выкл', 'Музика увімк/вимк'],
    'Music volume': ['Громкость музыки', 'Гучність музики'],
    'All games': ['Все игры', 'Усі ігри'],
    // mini games
    'Best results': ['Лучшие результаты', 'Найкращі результати'],
    'No results yet. Be the first!': ['Пока нет результатов. Будьте первым!', 'Поки немає результатів. Будьте першим!'],
    'The game is closed right now': ['Игра сейчас закрыта', 'Гра зараз закрита'],
    'The game is closed right now. Ask the host to open it, then reload this page.': ['Игра сейчас закрыта. Попросите организатора открыть её и обновите страницу.', 'Гра зараз закрита. Попросіть організатора відкрити її та оновіть сторінку.'],
    'Game over': ['Игра окончена', 'Гру закінчено'],
    'Saving…': ['Сохранение…', 'Збереження…'],
    'Play again': ['Играть ещё', 'Грати ще'],
    'Your best: {n}': ['Ваш рекорд: {n}', 'Ваш рекорд: {n}'],
    'The result was not saved: {e}': ['Результат не сохранён: {e}', 'Результат не збережено: {e}'],
    'Impossible score': ['Недопустимый результат', 'Неприпустимий результат'],
    'Fly up': ['Взлететь', 'Злетіти'],
    'or tap': ['или тап', 'або тап'],
    'Pass an obstacle': ['Пролететь препятствие', 'Пролетіти перешкоду'],
    'Hit a tree, icicle or snow': ['Удар о ёлку, сосульку или снег', 'Удар об ялинку, бурульку чи сніг'],
    'Attempts': ['Попытки', 'Спроби'],
    'Unlimited': ['Без ограничений', 'Без обмежень'],
    'Press Space or tap to fly': ['Нажмите пробел или тапните, чтобы лететь', 'Натисніть пробіл або тапніть, щоб летіти'],
    'Move': ['Движение', 'Рух'],
    'Present': ['Подарок', 'Подарунок'],
    'Retenza present': ['Подарок Retenza', 'Подарунок Retenza'],
    'Coal or icicle': ['Уголь или сосулька', 'Вугілля або бурулька'],
    '−1 life': ['−1 жизнь', '−1 життя'],
    'Lives': ['Жизни', 'Життя'],
    'Press ← or → to start': ['Нажмите ← или →, чтобы начать', 'Натисніть ← або →, щоб почати'],
    // quiz
    'Quiz not found': ['Квиз не найден', 'Квіз не знайдено'],
    'This link is not complete. Ask the host for the correct link.': ['Ссылка неполная. Попросите у организатора правильную.', 'Посилання неповне. Попросіть в організатора правильне.'],
    'This quiz does not exist or was removed.': ['Такого квиза нет или его удалили.', 'Такого квізу немає або його видалили.'],
    'This quiz is not active': ['Квиз не активен', 'Квіз не активний'],
    'This quiz is not active right now': ['Квиз сейчас не активен', 'Квіз зараз не активний'],
    'It is closed right now. Ask the host to open it, then reload this page.': ['Сейчас он закрыт. Попросите организатора открыть его и обновите страницу.', 'Зараз він закритий. Попросіть організатора відкрити його та оновіть сторінку.'],
    'Retenza · Quiz': ['Retenza · Квиз', 'Retenza · Квіз'],
    '{n} questions · faster correct answers earn more points': ['Вопросов: {n} · чем быстрее правильный ответ, тем больше очков', 'Запитань: {n} · що швидша правильна відповідь, то більше балів'],
    'questions': ['вопросов', 'запитань'],
    'You have already taken this quiz': ['Вы уже прошли этот квиз', 'Ви вже пройшли цей квіз'],
    'Start quiz': ['Начать квиз', 'Почати квіз'],
    'Question {n} / {total}': ['Вопрос {n} / {total}', 'Запитання {n} / {total}'],
    'Timer starts with the sound': ['Таймер начнётся вместе со звуком', 'Таймер почнеться разом зі звуком'],
    'Time left': ['Осталось времени', 'Залишилось часу'],
    'Guess the melody': ['Угадай мелодию', 'Вгадай мелодію'],
    'Guess the movie': ['Угадай фильм', 'Вгадай фільм'],
    'Type your answer…': ['Введите ответ…', 'Введіть відповідь…'],
    'Send': ['Отправить', 'Надіслати'],
    'Connection problem': ['Проблема со связью', 'Проблема зі зв’язком'],
    '{e}. Reload the page to continue.': ['{e}. Обновите страницу, чтобы продолжить.', '{e}. Оновіть сторінку, щоб продовжити.'],
    'Thank you!': ['Спасибо!', 'Дякуємо!'],
    'Listen to the melody': ['Послушайте мелодию', 'Послухайте мелодію'],
    'Listen to the clip': ['Послушайте отрывок', 'Послухайте уривок'],
    'Starting…': ['Запуск…', 'Запуск…'],
    'Play again ↻': ['Повторить', 'Повторити'],
    'Replay': ['Повторить', 'Повторити'],
    'Playing…': ['Играет…', 'Грає…'],
    'Clip finished': ['Отрывок закончился', 'Уривок закінчився'],
    'Clip finished — press “Play again” to hear it once more': ['Отрывок закончился — нажмите «Повторить», чтобы послушать ещё раз', 'Уривок закінчився — натисніть «Повторити», щоб послухати ще раз'],
    'Press “Play again” to start the sound': ['Нажмите «Повторить», чтобы включить звук', 'Натисніть «Повторити», щоб увімкнути звук'],
    'The clip could not be loaded.': ['Не удалось загрузить отрывок.', 'Не вдалося завантажити уривок.'],
    // Draw & Guess
    'Retenza · Team Game': ['Retenza · Командная игра', 'Retenza · Командна гра'],
    'Your name': ['Ваше имя', 'Ваше ім’я'],
    'Room code (e.g. TEAM)': ['Код комнаты (например TEAM)', 'Код кімнати (наприклад TEAM)'],
    'Admin code (only for the host)': ['Код админа (только для ведущего)', 'Код адміна (тільки для ведучого)'],
    'Join': ['Войти', 'Увійти'],
    'Everyone who enters the same code joins the same game.': ['Все, кто введёт один код, попадут в одну игру.', 'Усі, хто введе один код, потраплять в одну гру.'],
    'When a round starts, music plays. You can turn it down or off with the speaker button at the top.': ['Когда начнётся раунд, заиграет музыка. Сделать тише или выключить можно кнопкой динамика вверху.', 'Коли почнеться раунд, заграє музика. Зробити тихіше або вимкнути можна кнопкою динаміка вгорі.'],
    '🎵 Click to enable music': ['🎵 Включить музыку', '🎵 Увімкнути музику'],
    'Leave': ['Выйти', 'Вийти'],
    'Leave the game': ['Выйти из игры', 'Вийти з гри'],
    'Leave the game?': ['Выйти из игры?', 'Вийти з гри?'],
    'Players': ['Игроки', 'Гравці'],
    'Guessed': ['Угадано', 'Вгадано'],
    'guessed': ['угадано', 'вгадано'],
    'Eraser': ['Ластик', 'Гумка'],
    'Clear': ['Очистить', 'Очистити'],
    'Chat': ['Чат', 'Чат'],
    'Type your guess here': ['Пишите догадку здесь', 'Пишіть здогадку тут'],
    'Write your answer...': ['Ваш ответ...', 'Ваша відповідь...'],
    'Your answer...': ['Ваш ответ...', 'Ваша відповідь...'],
    'Room {code}': ['Комната {code}', 'Кімната {code}'],
    'Picture': ['Рисунок', 'Малюнок'],
    'of {n}': ['из {n}', 'з {n}'],
    'Game length': ['Длина игры', 'Тривалість гри'],
    'pictures': ['рисунков', 'малюнків'],
    '{n} pictures': ['Рисунков: {n}', 'Малюнків: {n}'],
    'Drawing': ['Рисует', 'Малює'],
    'Guessed it': ['Угадал(а)', 'Вгадав(ла)'],
    'you': ['вы', 'ви'],
    'Pictures guessed': ['Угадано рисунков', 'Вгадано малюнків'],
    'Start game': ['Начать игру', 'Почати гру'],
    'Word language': ['Язык слов', 'Мова слів'],
    'Waiting for players…': ['Ждём игроков…', 'Чекаємо на гравців…'],
    'Invite colleagues to room': ['Пригласите коллег в комнату', 'Запросіть колег у кімнату'],
    'Press “Start game” on the left.': ['Нажмите «Начать игру» слева.', 'Натисніть «Почати гру» ліворуч.'],
    'Waiting for the admin to start the game.': ['Ждём, пока админ начнёт игру.', 'Чекаємо, поки адмін почне гру.'],
    '{name} is choosing a word…': ['{name} выбирает слово…', '{name} обирає слово…'],
    'Turn over…': ['Ход окончен…', 'Хід закінчено…'],
    'Back to lobby': ['Вернуться в лобби', 'Повернутися в лобі'],
    'Waiting for the admin to start a new game…': ['Ждём, пока админ начнёт новую игру…', 'Чекаємо, поки адмін почне нову гру…'],
    'Choose a word to draw': ['Выберите слово для рисунка', 'Оберіть слово для малюнка'],
    'or type your own word': ['или введите своё слово', 'або введіть своє слово'],
    'Your own word...': ['Своё слово...', 'Своє слово...'],
    'Use it': ['Взять', 'Взяти'],
    'The word was': ['Это было слово', 'Це було слово'],
    'Correct answer': ['Правильный ответ', 'Правильна відповідь'],
    'guessed the word': ['угадал(а) слово', 'вгадав(ла) слово'],
    'guessers only': ['только для угадавших', 'лише для тих, хто вгадав'],
    'Guessers only...': ['Угадавшим...', 'Хто вгадав...'],
    'You are drawing': ['Вы рисуете', 'Ви малюєте'],
    'You guessed it!': ['Вы угадали!', 'Ви вгадали!'],
    'Message...': ['Сообщение...', 'Повідомлення...'],
    'Connection lost — reconnecting…': ['Связь потеряна — переподключаемся…', 'Зв’язок втрачено — перепідключаємось…'],
    'The game is open in another tab. Close this one or reload the page to play here.': ['Игра открыта в другой вкладке. Закройте эту или обновите страницу, чтобы играть здесь.', 'Гру відкрито в іншій вкладці. Закрийте цю або оновіть сторінку, щоб грати тут.'],
    'At least 2 players are needed. Game stopped.': ['Нужно минимум 2 игрока. Игра остановлена.', 'Потрібно щонайменше 2 гравці. Гру зупинено.'],
    'At least 2 players are needed': ['Нужно минимум 2 игрока', 'Потрібно щонайменше 2 гравці'],
    'Only one player left. Game stopped.': ['Остался один игрок. Игра остановлена.', 'Залишився один гравець. Гру зупинено.'],
    'The drawer left': ['Художник вышел', 'Художник вийшов'],
    '{name} joined the room': ['{name} в комнате', '{name} у кімнаті'],
    'FESTIVE ACTIVITY': ['ПРАЗДНИЧНАЯ АКТИВНОСТЬ', 'СВЯТКОВА АКТИВНІСТЬ'],
    'Decorate our shared tree, add a wish to the garland and leave thanks to colleagues on the holiday board': ['Украсьте нашу общую ёлку, добавьте пожелание на гирлянду и оставьте благодарность коллегам на праздничной доске', 'Прикрась нашу спільну ялинку, додай побажання на гірлянду та залиш подяку колегам на святковій дошці'],
    'GARLAND OF WISHES': ['ГИРЛЯНДА ПОЖЕЛАНИЙ', 'ГІРЛЯНДА ПОБАЖАНЬ'],
    '{n} wish': ['{n} пожелание', '{n} побажання'],
    '{n} wishes few': ['{n} пожелания', '{n} побажання'],
    '{n} wishes': ['{n} пожеланий', '{n} побажань'],
    'Add a wish': ['Добавить пожелание', 'Додати побажання'],
    'Tree ornaments': ['Украшения для ёлки', 'Прикраси для ялинки'],
    'Drag an ornament onto the tree, or pick one and tap the tree': ['Перетащите украшение на ёлку или выберите его и нажмите на ёлку', 'Перетягни прикрасу на ялинку або обери її та натисни на ялинку'],
    'Every ornament helps the tree grow': ['Каждое украшение помогает ёлке расти', 'Кожна прикраса допомагає ялинці рости'],
    'Board of thanks': ['Доска благодарностей', 'Дошка подяк'],
    'Leave warm words for colleagues': ['Оставьте тёплые слова коллегам', 'Залиш теплі слова колегам'],
    'Add thanks': ['Добавить благодарность', 'Додати подяку'],
    'Your warm words for colleagues will appear here.': ['Здесь появятся твои тёплые слова для коллег.', 'Тут з’являться твої теплі слова для колег.'],
    'Small words. Big meaning.': ['Маленькие слова — большой смысл ✨', 'Маленькі слова — велике значення ✨'],
    'The tree grows with our team': ['Ёлка растёт вместе с нашей командой', 'Ялинка росте разом із нашою командою'],
    '{n} ornaments · every contribution matters': ['{n} украшений · каждый вклад важен', '{n} прикрас · кожен внесок має значення'],
    'Hang it on the green branches': ['Повесьте на зелёные ветки', 'Повісь на зелені гілки'],
    'To whom (name)': ['Кому (имя)', 'Кому (ім’я)'],
    'Or write your own words…': ['Или напишите свои слова…', 'Або напиши свої слова…'],
    'Write your wish…': ['Напишите пожелание…', 'Напиши побажання…'],
    'Your name (optional)': ['Ваше имя (необязательно)', 'Твоє ім’я (необов’язково)'],
    'Cancel': ['Отмена', 'Скасувати'],
    'Send': ['Отправить', 'Надіслати'],
    'To {name}': ['Для {name}', 'Для {name}'],
    'from {name}': ['от {name}', 'від {name}'],
    'No thanks yet. Be the first!': ['Пока нет благодарностей. Будьте первым!', 'Поки немає подяк. Будьте першим!'],
    'Thank you for your support!': ['Спасибо за поддержку!', 'Дякую за підтримку!'],
    'Thanks for the help!': ['Спасибо за помощь!', 'Дякую за допомогу!'],
    'You are awesome!': ['Ты супер!', 'Ти супер!'],
    'Thanks for the teamwork!': ['Спасибо за командную работу!', 'Дякую за командну роботу!'],
    'This page is closed right now. Ask the host to open it, then reload this page.': ['Эта страница сейчас закрыта. Попросите организатора открыть её и обновите страницу.', 'Ця сторінка зараз закрита. Попросіть організатора відкрити її та оновіть сторінку.'],
    'This page is closed right now': ['Эта страница сейчас закрыта', 'Ця сторінка зараз закрита'],
    'Too fast. Wait a little': ['Слишком быстро. Подождите немного', 'Занадто швидко. Зачекайте трохи'],
    'Fill in the text': ['Заполните текст', 'Заповніть текст'],
    'No more room here': ['Здесь больше нет места', 'Тут більше немає місця'],
    'Garland of wishes': ['Гирлянда пожеланий', 'Гірлянда побажань'],
    'Drag an ornament onto the tree, or pick one and tap a free spot': ['Перетащите украшение на ёлку или выберите его и нажмите на свободное место.', 'Перетягни прикрасу на ялинку або обери її та натисни на вільне місце.'],
    '{n} new ornaments · every contribution matters': ['{n} новых украшений · каждый вклад важен', '{n} нових прикрас · Кожен внесок має значення'],
    'Your wish': ['Ваше пожелание', 'Твоє побажання'],
    'From (optional)': ['От кого (необязательно)', 'Від кого (необов’язково)'],
    'Card color': ['Цвет карточки', 'Колір картки'],
    'Preview': ['Предпросмотр', 'Попередній перегляд'],
    'To': ['Кому', 'Кому'],
    'Thanks text': ['Текст благодарности', 'Текст подяки'],
    'Pick a ready thanks': ['Выбрать готовую благодарность', 'Обрати готову подяку'],
    'Write my own': ['Написать свою', 'Написати власну'],
    'Magnet': ['Магнит', 'Магніт'],
    'Close': ['Закрыть', 'Закрити'],
    'Fill in this field': ['Заполните это поле', 'Заповніть це поле'],
    'Wish added': ['Пожелание добавлено', 'Побажання додано'],
    'Thanks added': ['Благодарность добавлена', 'Подяку додано'],
    'Ornament hung': ['Украшение повешено', 'Прикрасу повішено'],
    'Pick an ornament first': ['Сначала выберите украшение', 'Спочатку обери прикрасу'],
    'This spot was just taken': ['Это место только что заняли', 'Це місце щойно зайняли'],
    'Expand': ['Развернуть', 'Розгорнути'],
    'Previous': ['Назад', 'Назад'],
    'Next': ['Дальше', 'Далі'],
    'All': ['Все', 'Усі'],
    'Pick a spot on the branches': ['Выбери место на ветках', 'Обери місце на гілках'],
    'All wishes': ['Все пожелания', 'Усі побажання'],
    'All thanks': ['Все благодарности', 'Усі подяки'],
    'Ornament {n}': ['Украшение {n}', 'Прикраса {n}'],
    'Sending…': ['Отправка…', 'Надсилання…'],
    'Move ornament': ['Переместить украшение', 'Перемістити прикрасу'],
    'Remove ornament': ['Убрать украшение', 'Прибрати прикрасу'],
    'Pick a new spot for the ornament': ['Выберите новое место для украшения', 'Обери нове місце для прикраси'],
    'Edit': ['Редактировать', 'Редагувати'],
    'Delete': ['Удалить', 'Видалити'],
    'Delete this? It cannot be undone.': ['Удалить? Это нельзя отменить.', 'Видалити? Цю дію не можна скасувати.'],
    'Yes, delete': ['Да, удалить', 'Так, видалити'],
    'Save': ['Сохранить', 'Зберегти'],
    'Saved': ['Сохранено', 'Збережено'],
    'Ornament moved': ['Украшение перемещено', 'Прикрасу переміщено'],
    'Ornament removed': ['Украшение убрано', 'Прикрасу прибрано'],
    'Deleted': ['Удалено', 'Видалено'],
    'Restart the tree': ['Перезапустить ёлку', 'Перезапустити ялинку'],
    'Restart the activity': ['Перезапустить активность', 'Перезапустити активність'],
    'Restart the tree? All ornaments will be removed, wishes and thanks stay.': ['Перезапустить ёлку? Все украшения будут убраны, пожелания и благодарности останутся.', 'Перезапустити ялинку? Усі прикраси буде прибрано, побажання та подяки залишаться.'],
    'Restart the whole activity? Everything will be erased.': ['Перезапустить всю активность? Всё будет удалено.', 'Перезапустити всю активність? Усе буде видалено.'],
    'Yes, restart': ['Да, перезапустить', 'Так, перезапустити'],
    'Admin': ['Админ', 'Адмін'],
    'Admin code': ['Код админа', 'Код адміна'],
    'Wrong admin code': ['Неверный код', 'Невірний код'],
    'Enter': ['Войти', 'Увійти'],
    'Not allowed': ['Нет доступа', 'Немає доступу'],
    'Not found': ['Не найдено', 'Не знайдено'],
    'The board is empty. Leave the first thanks!': ['Здесь пока пусто. Оставьте первую благодарность коллеге!', 'Тут поки що порожньо. Залиш першу подяку колезі!'],
    'Ornament': ['Украшение', 'Прикраса'],
    '{name} left': ['{name} вышел(а)', '{name} вийшов(ла)']
  };
  const LANGS = [['en', 'English'], ['ru', 'Русский'], ['uk', 'Українська']];
  let lang = null;
  try { lang = localStorage.getItem('uiLang'); } catch (e) {}
  if (!LANGS.some(l => l[0] === lang)) { const n = (navigator.language || '').slice(0, 2); lang = n === 'ru' || n === 'uk' ? n : 'en'; }
  if (window.FORCE_LANG) lang = window.FORCE_LANG; // a page that exists in one language only (the Christmas tree)
  document.documentElement.lang = lang;

  window.T = (key, vars) => {
    const row = D[key];
    let s = lang === 'en' || !row ? key : row[lang === 'ru' ? 0 : 1];
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
    return s;
  };
  window.uiLang = lang;
  // choosing the language is a separate first step; later it can be changed with the small button on the entry screen
  const STEP = 'langJustChosen'; // set only for the reload that follows a choice
  window.langPicker = () => '<div class="langPick">' + LANGS.map(l => `<button type="button" data-lang="${l[0]}"${l[0] === lang ? ' class="on"' : ''}>${l[1]}</button>`).join('') + '</div>';
  function showStep() {
    if (document.getElementById('langStep')) return;
    document.body.insertAdjacentHTML('beforeend', '<div id="langStep"><img src="logo.png" alt=""><h2>Choose your language</h2><p>Выберите язык · Оберіть мову</p>' +
      LANGS.map(l => `<button type="button" data-lang="${l[0]}">${l[1]}</button>`).join('') + '</div>');
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-lang]'); if (!b) return;
    try { localStorage.setItem('uiLang', b.dataset.lang); } catch (err) {}
    if (b.dataset.lang === lang) { const step = document.getElementById('langStep'); if (step) step.remove(); return; }
    const typed = {};
    document.querySelectorAll('input[id]:not([type=range]):not([type=password])').forEach(i => { if (i.value) typed[i.id] = i.value; });
    try { sessionStorage.setItem('typed', JSON.stringify(typed)); sessionStorage.setItem(STEP, '1'); } catch (err) {}
    location.reload(); // everything is drawn again in the chosen language
  });
  window.restoreTyped = () => {
    try {
      const typed = JSON.parse(sessionStorage.getItem('typed') || '{}');
      let left = false;
      Object.keys(typed).forEach(id => { const i = document.getElementById(id); if (i) i.value = typed[id]; else left = true; });
      if (!left) sessionStorage.removeItem('typed');
    } catch (e) {}
  };

  // translate the text that is written directly in the page (runs once, before any names appear)
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) { const t = n.nodeValue.trim(); if (D[t]) n.nodeValue = n.nodeValue.replace(t, T(t)); }
  document.querySelectorAll('[placeholder],[title]').forEach(el => ['placeholder', 'title'].forEach(a => { const v = el.getAttribute(a); if (D[v]) el.setAttribute(a, T(v)); }));
  document.querySelectorAll('[data-picker]').forEach(el => (el.innerHTML = window.langPicker()));
  window.restoreTyped();
  // every time the page is opened, but never in the middle of a game (quiz being answered, drawing room re-entry)
  let skip = false;
  try {
    const quiz = new URLSearchParams(location.search).get('quiz');
    skip = !!(sessionStorage.getItem(STEP) || sessionStorage.getItem('rejoin') || (quiz && localStorage.getItem('qaid:' + quiz)));
    sessionStorage.removeItem(STEP);
  } catch (e) {}
  if (!skip && !window.FORCE_LANG) showStep();
})();
