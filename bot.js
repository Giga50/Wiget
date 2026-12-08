import { Bot } from "grammy";
import { createClient } from "@supabase/supabase-js";
import { createServer } from "node:http";

const { BOT_TOKEN, SUPABASE_URL, SUPABASE_KEY } = process.env;

if (!BOT_TOKEN || !SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Не заданы переменные окружения");
  process.exit(1);
}

const bot = new Bot(BOT_TOKEN);
const db = createClient(SUPABASE_URL, SUPABASE_KEY);

const ADMIN_ID = "8533114483";
const NO_COOLDOWN_USER_IDS = new Set([ADMIN_ID]);

const PHONE_MODELS = [
  ["iPhone 15 Pro Max", 1],
  ["iPhone 15 Pro", 1],
  ["iPhone 15", 0],
  ["iPhone 14 Pro Max", 1],
  ["iPhone 14 Pro", 1],
  ["iPhone 14", 0],
  ["iPhone 13 Pro Max", 1],
  ["iPhone 13 Pro", 1],
  ["iPhone 13", 0],
  ["iPhone 12 Pro Max", 1],
  ["iPhone 12 Pro", 1],
  ["iPhone 12", 0],
  ["iPhone 11 Pro Max", 1],
  ["iPhone 11 Pro", 1],
  ["iPhone 11", 0],
  ["iPhone XS Max", 1],
  ["iPhone XS", 1],
  ["iPhone XR", 0],
  ["iPhone X", 1],
  ["iPhone 8 Plus", 0],
  ["iPhone 8", 0],
  ["iPhone SE 2022", 0],
  ["iPhone SE 2020", 0],
  ["iPhone SE 2016", 0],

  ["Samsung Galaxy S24 Ultra", 1],
  ["Samsung Galaxy S24+", 1],
  ["Samsung Galaxy S24", 1],
  ["Samsung Galaxy S23 Ultra", 1],
  ["Samsung Galaxy S23+", 1],
  ["Samsung Galaxy S23", 1],
  ["Samsung Galaxy S22 Ultra", 1],
  ["Samsung Galaxy S22", 1],
  ["Samsung Galaxy S21 Ultra", 1],
  ["Samsung Galaxy S21", 1],
  ["Samsung Galaxy Note 20 Ultra", 1],
  ["Samsung Galaxy Note 10+", 1],
  ["Samsung Galaxy Z Fold 5", 1],
  ["Samsung Galaxy Z Flip 5", 1],
  ["Samsung Galaxy A54", 0],
  ["Samsung Galaxy A53", 0],
  ["Samsung Galaxy A52", 0],
  ["Samsung Galaxy A50", 0],
  ["Samsung Galaxy A34", 0],
  ["Samsung Galaxy A32", 0],
  ["Samsung Galaxy M34", 0],

  ["Google Pixel 8 Pro", 1],
  ["Google Pixel 8", 1],
  ["Google Pixel 7 Pro", 1],
  ["Google Pixel 7", 1],
  ["Google Pixel 6 Pro", 1],
  ["Google Pixel 6", 0],
  ["Google Pixel 5", 0],
  ["Google Pixel 4 XL", 1],
  ["Google Pixel 4a", 0],

  ["Xiaomi 14 Ultra", 1],
  ["Xiaomi 14", 1],
  ["Xiaomi 13 Ultra", 1],
  ["Xiaomi 13 Pro", 1],
  ["Xiaomi 13", 1],
  ["Xiaomi 12T Pro", 1],
  ["Xiaomi 12", 0],
  ["Xiaomi Mi 11 Ultra", 1],
  ["Xiaomi Mi 11", 0],
  ["Redmi Note 13 Pro+", 0],
  ["Redmi Note 12 Pro", 0],
  ["Redmi Note 11", 0],
  ["Redmi Note 10 Pro", 0],
  ["Redmi Note 8", 0],
  ["POCO F5 Pro", 1],
  ["POCO F5", 0],
  ["POCO X6 Pro", 0],

  ["OnePlus 12", 1],
  ["OnePlus 11", 1],
  ["OnePlus 10 Pro", 1],
  ["OnePlus 9 Pro", 1],
  ["OnePlus 8T", 0],
  ["OnePlus Nord 3", 0],

  ["Huawei P60 Pro", 1],
  ["Huawei P50 Pro", 1],
  ["Huawei P40 Pro", 1],
  ["Huawei Mate 50 Pro", 1],
  ["Huawei Mate 40 Pro", 1],
  ["Huawei Nova 11", 0],

  ["Sony Xperia 1 V", 1],
  ["Sony Xperia 5 IV", 1],
  ["Sony Xperia 1 III", 1],
  ["Sony Xperia XZ3", 0],

  ["Motorola Edge 40 Pro", 1],
  ["Motorola Edge 30 Ultra", 1],
  ["Motorola Razr 40 Ultra", 1],

  ["Nothing Phone 2", 1],
  ["Nothing Phone 1", 0],

  ["Nokia Lumia 950 XL", 1],
  ["Nokia Lumia 950", 1],
  ["Nokia Lumia 930", 1],
  ["Nokia Lumia 1020", 1],
  ["Nokia Lumia 1520", 1],
  ["Nokia Lumia 640", 0],
  ["Nokia Lumia 900", 0],
  ["Nokia Lumia 710", 0]
].map(([name, flagship]) => ({
  name,
  flagship: Boolean(flagship)
}));

function pickPhone() {
  // ESP32 Ultra. Шанс 0,1%.
  if (Math.random() * 100 < 0.1) {
    return {
      name: "ESP32 Ultra",
      flagship: true,
      rarity: "Ультра-флагман",
      price: 999999
    };
  }

  const roll = Math.random() * 100;

  let rarity;

  if (roll < 2) rarity = "Легендарная";
  else if (roll < 7) rarity = "Эпическая";
  else if (roll < 20) rarity = "Редкая";
  else if (roll < 45) rarity = "Необычная";
  else rarity = "Обычная";

  let pool = PHONE_MODELS;

  if (
    rarity === "Легендарная" ||
    rarity === "Эпическая"
  ) {
    pool = PHONE_MODELS.filter(p => p.flagship);
  } else if (
    rarity === "Обычная" ||
    rarity === "Необычная"
  ) {
    pool = PHONE_MODELS.filter(p => !p.flagship);
  }

  const model = pool[
    Math.floor(Math.random() * pool.length)
  ];

  const prices = {
    "Обычная": 10,
    "Необычная": 25,
    "Редкая": 60,
    "Эпическая": 150,
    "Легендарная": 400
  };

  return {
    ...model,
    rarity,
    price: prices[rarity]
  };
}

// HTTP сервер для Render
const server = createServer((req, res) => {
  if (req.url === "/healthz") {
    res.writeHead(200, {
      "Content-Type": "application/json"
    });

    return res.end(JSON.stringify({
      ok: true,
      service: "Wiget"
    }));
  }

  res.writeHead(404);
  res.end("Not found");
});

server.listen(
  process.env.PORT || 3000,
  "0.0.0.0"
);

// START
bot.command("start", async ctx => {
  await ctx.reply(
    "Wiget запущен!\n\n" +
    "/profile , профиль\n" +
    "/tcard , получить карточку\n" +
    "/wikart , получить карточку\n" +
    "викарт , получить карточку\n" +
    "/inventory , инвентарь\n" +
    "/sell , продать карточку\n" +
    "/top , рейтинг"
  );
});

// PROFILE
bot.command("profile", async ctx => {
  const user = ctx.from;

  const { data, error } = await db
    .from("profiles")
    .select("*")
    .eq("telegram_id", user.id)
    .maybeSingle();

  if (error) {
    console.error(error);
    return ctx.reply("Ошибка базы данных.");
  }

  if (!data) {
    const { error: insertError } = await db
      .from("profiles")
      .insert({
        telegram_id: user.id,
        username: user.username || user.first_name,
        cards: 0,
        vicoin: 0
      });

    if (insertError) {
      console.error(insertError);
      return ctx.reply("Ошибка создания профиля.");
    }

    return ctx.reply(
      "Профиль создан.\n" +
      "Карточек: 0\n" +
      "Викоинов: 0"
    );
  }

  await ctx.reply(
    `Профиль: ${data.username || user.first_name}\n` +
    `Карточек: ${data.cards}\n` +
    `Викоинов: ${data.vicoin ?? 0}`
  );
});

// ОБЩАЯ ФУНКЦИЯ ВЫДАЧИ КАРТОЧКИ
const giveCard = async ctx => {
  const user = ctx.from;

  const noCooldown = NO_COOLDOWN_USER_IDS.has(
    String(user.id)
  );

  const { data: profile, error } = await db
    .from("profiles")
    .select("*")
    .eq("telegram_id", user.id)
    .maybeSingle();

  if (error) {
    console.error(error);
    return ctx.reply("Ошибка базы данных.");
  }

  if (!noCooldown && profile?.last_card_at) {
    const elapsed =
      Date.now() -
      new Date(profile.last_card_at).getTime();

    const remaining = 3600000 - elapsed;

    if (remaining > 0) {
      return ctx.reply(
        `Подожди ${Math.ceil(remaining / 60000)} минут.`
      );
    }
  }

  const phone = pickPhone();
  const newCards = (profile?.cards || 0) + 1;

  const { error: inventoryError } = await db
    .from("inventory")
    .insert({
      user_id: user.id,
      phone_name: phone.name,
      rarity: phone.rarity,
      price: phone.price
    });

  if (inventoryError) {
    console.error(inventoryError);
    return ctx.reply("Ошибка сохранения карточки.");
  }

  const { error: saveError } = await db
    .from("profiles")
    .upsert({
      telegram_id: user.id,
      username: user.username || user.first_name,
      cards: newCards,
      vicoin: profile?.vicoin ?? 0,
      last_card_at: new Date().toISOString()
    }, {
      onConflict: "telegram_id"
    });

  if (saveError) {
    console.error(saveError);
    return ctx.reply("Ошибка обновления профиля.");
  }

  await ctx.reply(
    `ТВОЯ КАРТОЧКА\n\n` +
    `📱 ${phone.name}\n` +
    `Редкость: ${phone.rarity}\n` +
    `Флагман: ${phone.flagship ? "Да" : "Нет"}\n` +
    `Продажа: ${phone.price.toLocaleString("ru-RU")} викоинов\n\n` +
    `Всего карточек: ${newCards}`
  );
};

// ТРИ СПОСОБА ПОЛУЧИТЬ КАРТОЧКУ
bot.command("tcard", giveCard);
bot.command("wikart", giveCard);
bot.hears(/^викарт$/i, giveCard);

// ИНВЕНТАРЬ С СТРАНИЦАМИ
bot.command("inventory", async ctx => {
  const pageSize = 10;

  const requestedPage = Number.parseInt(
    ctx.match,
    10
  );

  const page =
    Number.isFinite(requestedPage) &&
    requestedPage > 0
      ? requestedPage
      : 1;

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;

  const [
    { data, error },
    { count, error: countError }
  ] = await Promise.all([
    db.from("inventory")
      .select("id,phone_name,rarity,price")
      .eq("user_id", ctx.from.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to),

    db.from("inventory")
      .select("id", {
        count: "exact",
        head: true
      })
      .eq("user_id", ctx.from.id)
  ]);

  if (error || countError) {
    console.error(error || countError);
    return ctx.reply("Ошибка загрузки инвентаря.");
  }

  const total = count || 0;

  if (!total) {
    return ctx.reply(
      "Инвентарь пуст. Напиши /tcard."
    );
  }

  const pages = Math.ceil(total / pageSize);

  if (page > pages) {
    return ctx.reply(
      `Такой страницы нет. Всего страниц: ${pages}.`
    );
  }

  const lines = data.map((card, i) => {
    const number = from + i + 1;

    const mark =
      card.rarity === "Ультра-флагман"
        ? " ★★★"
        : "";

    return (
      `#${number} ${card.phone_name}${mark}\n` +
      `Редкость: ${card.rarity}\n` +
      `Цена: ${Number(card.price).toLocaleString("ru-RU")} викоинов\n` +
      `ID: ${card.id}`
    );
  });

  await ctx.reply(
    `ТВОЙ ИНВЕНТАРЬ\n` +
    `Всего карточек: ${total}\n` +
    `Страница: ${page}/${pages}\n\n` +
    lines.join("\n\n") +
    `\n\nСледующая страница: /inventory ${Math.min(page + 1, pages)}`
  );
});

// ПРОДАЖА ПОСЛЕДНЕЙ КАРТОЧКИ
bot.command("sell", async ctx => {
  const { data, error } = await db.rpc(
    "sell_latest_wiget_card",
    {
      p_user_id: ctx.from.id
    }
  );

  if (error) {
    console.error(error);
    return ctx.reply("Ошибка продажи карточки.");
  }

  const sale = Array.isArray(data)
    ? data[0]
    : data;

  if (!sale) {
    return ctx.reply(
      "Нет карточек для продажи."
    );
  }

  await ctx.reply(
    `Карточка продана!\n\n` +
    `${sale.phone_name}\n` +
    `Редкость: ${sale.rarity}\n` +
    `Получено: ${Number(sale.sale_price).toLocaleString("ru-RU")} викоинов\n` +
    `Баланс: ${Number(sale.new_balance).toLocaleString("ru-RU")} викоинов`
  );
});

// РЕЙТИНГ
bot.command("top", async ctx => {
  const { data, error } = await db
    .from("profiles")
    .select("username,cards")
    .order("cards", {
      ascending: false
    })
    .limit(10);

  if (error) {
    console.error(error);
    return ctx.reply("Ошибка рейтинга.");
  }

  if (!data?.length) {
    return ctx.reply("Рейтинг пуст.");
  }

  const result = data.map((item, index) =>
    `${index + 1}. ${item.username || "Игрок"} , ${item.cards}`
  );

  await ctx.reply(
    "ТОП ИГРОКОВ\n\n" +
    result.join("\n")
  );
});

// ОБРАБОТКА ОШИБОК
bot.catch(error => {
  console.error("Bot error:", error);
});

bot.start();

console.log("Wiget запущен");
  
