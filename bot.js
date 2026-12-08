
import { Bot } from "grammy";
import { createClient } from "@supabase/supabase-js";
import { createServer } from "node:http";

const { BOT_TOKEN, SUPABASE_URL, SUPABASE_KEY } = process.env;

if (!BOT_TOKEN || !SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Не заданы BOT_TOKEN, SUPABASE_URL или SUPABASE_KEY");
  process.exit(1);
}

const bot = new Bot(BOT_TOKEN);
const db = createClient(SUPABASE_URL, SUPABASE_KEY);

const ADMIN_ID = "8533114483";
const NO_COOLDOWN_USER_IDS = new Set([ADMIN_ID]);

const RARITY_PRICES = {
  "Обычная": 10,
  "Необычная": 25,
  "Редкая": 60,
  "Эпическая": 150,
  "Легендарная": 400,
  "Ультра-флагман": 999999
};

const ACHIEVEMENTS = [
  { code: "first_card", title: "Первая карточка", description: "Получи первую карточку", check: p => p.cards >= 1 },
  { code: "collector_10", title: "Коллекционер", description: "Собери 10 карточек", check: p => p.cards >= 10 },
  { code: "collector_50", title: "Опытный коллекционер", description: "Собери 50 карточек", check: p => p.cards >= 50 },
  { code: "collector_100", title: "Сотня", description: "Собери 100 карточек", check: p => p.cards >= 100 },
  { code: "level_5", title: "Пятый уровень", description: "Достигни 5 уровня", check: p => p.level >= 5 },
  { code: "level_10", title: "Десятый уровень", description: "Достигни 10 уровня", check: p => p.level >= 10 }
];

function formatNumber(value) {
  return Number(value || 0).toLocaleString("ru-RU");
}

function getLevel(xp) {
  return Math.floor(Number(xp || 0) / 100) + 1;
}

function getXpForNextLevel(xp) {
  return 100 - (Number(xp || 0) % 100);
}

async function getProfile(user) {
  const { data, error } = await db
    .from("profiles")
    .select("*")
    .eq("telegram_id", user.id)
    .maybeSingle();

  if (error) throw error;
  if (data) return data;

  const { data: created, error: createError } = await db
    .from("profiles")
    .insert({
      telegram_id: user.id,
      username: user.username || user.first_name || "Игрок",
      cards: 0,
      vicoin: 0,
      xp: 0,
      level: 1
    })
    .select()
    .single();

  if (createError) throw createError;
  return created;
}

async function addAchievement(userId, code) {
  const { data: existing, error: findError } = await db
    .from("player_achievements")
    .select("id")
    .eq("telegram_id", userId)
    .eq("achievement_code", code)
    .maybeSingle();

  if (findError) {
    console.error(findError);
    return false;
  }

  if (existing) return false;

  const { error } = await db
    .from("player_achievements")
    .insert({
      telegram_id: userId,
      achievement_code: code
    });

  if (error) {
    console.error(error);
    return false;
  }

  return true;
}

async function checkAchievements(userId) {
  const { data: profile, error } = await db
    .from("profiles")
    .select("cards,level")
    .eq("telegram_id", userId)
    .single();

  if (error || !profile) return [];

  const unlocked = [];

  for (const achievement of ACHIEVEMENTS) {
    if (achievement.check(profile)) {
      const added = await addAchievement(userId, achievement.code);
      if (added) unlocked.push(achievement.title);
    }
  }

  return unlocked;
}

async function addXp(userId, amount) {
  const { data: profile, error } = await db
    .from("profiles")
    .select("xp")
    .eq("telegram_id", userId)
    .single();

  if (error || !profile) return;

  const xp = Number(profile.xp || 0) + amount;

  await db
    .from("profiles")
    .update({
      xp,
      level: getLevel(xp)
    })
    .eq("telegram_id", userId);
}

async function pickPhone() {
  // Ультра-редкая карточка ESP32 Ultra.
  if (Math.random() < 0.001) {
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

  const { count, error: countError } = await db
    .from("phone_catalog")
    .select("id", { count: "exact", head: true })
    .eq("rarity", rarity);

  if (countError) throw countError;

  if (count > 0) {
    const offset = Math.floor(Math.random() * count);

    const { data, error } = await db
      .from("phone_catalog")
      .select("phone_name,flagship,rarity,price")
      .eq("rarity", rarity)
      .range(offset, offset);

    if (error) throw error;

    if (data?.length) {
      const item = data[0];
      return {
        name: item.phone_name,
        flagship: item.flagship,
        rarity: item.rarity,
        price: item.price
      };
    }
  }

  // Запасной вариант, если каталог временно пуст.
  const fallback = [
    ["iPhone 15 Pro Max", true],
    ["iPhone 14 Pro", true],
    ["Samsung Galaxy S24 Ultra", true],
    ["Samsung Galaxy A50", false],
    ["Google Pixel 8", true],
    ["Xiaomi 14", true],
    ["Nokia Lumia 950 XL", true],
    ["Nokia Lumia 640", false],
    ["Redmi Note 13 Pro+", false],
    ["OnePlus 12", true]
  ];

  const pool = fallback.filter(item =>
    rarity === "Легендарная" || rarity === "Эпическая"
      ? item[1]
      : rarity === "Обычная" || rarity === "Необычная"
        ? !item[1]
        : true
  );

  const model = pool[Math.floor(Math.random() * pool.length)];

  return {
    name: model[0],
    flagship: model[1],
    rarity,
    price: RARITY_PRICES[rarity]
  };
}

// HTTP сервер для Render.
const server = createServer((req, res) => {
  if (req.url === "/" || req.url === "/healthz") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({
      ok: true,
      service: "Wiget",
      version: "2.0"
    }));
  }

  res.writeHead(404);
  res.end("Not found");
});

server.listen(process.env.PORT || 3000, "0.0.0.0");

// СТАРТ И СПИСОК КОМАНД.
bot.command("start", async ctx => {
  try {
    await getProfile(ctx.from);

    await ctx.reply(
      "WIGET 2.0\n\n" +
      "Карточки:\n" +
      "/tcard , получить карточку\n" +
      "/wikart , получить карточку\n" +
      "викарт , получить карточку\n" +
      "/inventory , инвентарь\n" +
      "/sell , продать последнюю карточку\n\n" +
      "Профиль:\n" +
      "/profile , профиль и уровень\n" +
      "/top , рейтинг игроков\n" +
      "/collection , коллекция\n" +
      "/achievements , достижения\n\n" +
      "Экономика:\n" +
      "/daily , ежедневная награда\n" +
      "/shop , магазин\n" +
      "/buyshop ID , купить товар\n" +
      "/market , рынок\n" +
      "/list ID ЦЕНА , выставить карточку\n" +
      "/buy ID , купить лот\n" +
      "/unlist ID , снять лот\n" +
      "/event , активные события"
    );
  } catch (error) {
    console.error(error);
    await ctx.reply("Ошибка создания профиля.");
  }
});

// ПРОФИЛЬ.
bot.command("profile", async ctx => {
  try {
    const profile = await getProfile(ctx.from);

    const { count } = await db
      .from("player_achievements")
      .select("id", { count: "exact", head: true })
      .eq("telegram_id", ctx.from.id);

    await ctx.reply(
      `ПРОФИЛЬ ${profile.username || ctx.from.first_name}\n\n` +
      `Карточек: ${formatNumber(profile.cards)}\n` +
      `Викоинов: ${formatNumber(profile.vicoin)}\n` +
      `Уровень: ${profile.level || 1}\n` +
      `Опыт: ${formatNumber(profile.xp)} XP\n` +
      `До уровня: ${getXpForNextLevel(profile.xp)} XP\n` +
      `Достижений: ${count || 0}`
    );
  } catch (error) {
    console.error(error);
    await ctx.reply("Ошибка загрузки профиля.");
  }
});

// ВЫДАЧА КАРТОЧКИ.
const giveCard = async ctx => {
  try {
    const user = ctx.from;
    const profile = await getProfile(user);

    const noCooldown = NO_COOLDOWN_USER_IDS.has(String(user.id));

    if (!noCooldown && profile.last_card_at) {
      const elapsed = Date.now() - new Date(profile.last_card_at).getTime();
      const remaining = 3600000 - elapsed;

      if (remaining > 0) {
        return ctx.reply(
          `Следующая карточка будет доступна через ${Math.ceil(remaining / 60000)} мин.`
        );
      }
    }

    const phone = await pickPhone();

    const { error: inventoryError } = await db
      .from("inventory")
      .insert({
        user_id: user.id,
        phone_name: phone.name,
        rarity: phone.rarity,
        price: phone.price
      });

    if (inventoryError) throw inventoryError;

    const newCards = Number(profile.cards || 0) + 1;

    const { error: profileError } = await db
      .from("profiles")
      .update({
        username: user.username || user.first_name || "Игрок",
        cards: newCards,
        last_card_at: new Date().toISOString()
      })
      .eq("telegram_id", user.id);

    if (profileError) throw profileError;

    await addXp(user.id, 10);

    const unlocked = await checkAchievements(user.id);

    let message =
      `ТВОЯ КАРТОЧКА\n\n` +
      `Телефон: ${phone.name}\n` +
      `Редкость: ${phone.rarity}\n` +
      `Флагман: ${phone.flagship ? "Да" : "Нет"}\n` +
      `Цена: ${formatNumber(phone.price)} викоинов\n\n` +
      `Всего карточек: ${newCards}\n` +
      `Получено: +10 XP`;

    if (unlocked.length) {
      message += `\n\nНовое достижение: ${unlocked.join(", ")}`;
    }

    await ctx.reply(message);
  } catch (error) {
    console.error(error);
    await ctx.reply("Не удалось выдать карточку. Проверь базу данных.");
  }
};

bot.command("tcard", giveCard);
bot.command("wikart", giveCard);
bot.hears(/^викарт$/i, giveCard);

// ИНВЕНТАРЬ.
bot.command("inventory", async ctx => {
  try {
    const pageSize = 10;
    const requestedPage = Number.parseInt(ctx.match, 10);
    const page = Number.isFinite(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1;

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data, error, count } = await db
      .from("inventory")
      .select("id,phone_name,rarity,price", { count: "exact" })
      .eq("user_id", ctx.from.id)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to);

    if (error) throw error;

    if (!count) {
      return ctx.reply("Инвентарь пуст. Напиши /tcard.");
    }

    const pages = Math.ceil(count / pageSize);

    if (page > pages) {
      return ctx.reply(`Такой страницы нет. Всего страниц: ${pages}.`);
    }

    const lines = data.map((card, index) =>
      `#${from + index + 1} ${card.phone_name}\n` +
      `Редкость: ${card.rarity}\n` +
      `Цена: ${formatNumber(card.price)} викоинов\n` +
      `ID: ${card.id}`
    );

    await ctx.reply(
      `ТВОЙ ИНВЕНТАРЬ\n` +
      `Карточек: ${count}\n` +
      `Страница: ${page}/${pages}\n\n` +
      lines.join("\n\n") +
      `\n\nСледующая: /inventory ${Math.min(page + 1, pages)}`
    );
  } catch (error) {
    console.error(error);
    await ctx.reply("Ошибка загрузки инвентаря.");
  }
});

// ПРОДАЖА ПОСЛЕДНЕЙ КАРТОЧКИ.
bot.command("sell", async ctx => {
  try {
    const { data, error } = await db.rpc("sell_latest_wiget_card", {
      p_user_id: ctx.from.id
    });

    if (error) throw error;

    const sale = Array.isArray(data) ? data[0] : data;

    if (!sale) {
      return ctx.reply("У тебя нет карточек для продажи.");
    }

    await ctx.reply(
      `Карточка продана!\n\n` +
      `${sale.phone_name}\n` +
      `Редкость: ${sale.rarity}\n` +
      `Получено: ${formatNumber(sale.sale_price)} викоинов\n` +
      `Баланс: ${formatNumber(sale.new_balance)} викоинов`
    );
  } catch (error) {
    console.error(error);
    await ctx.reply("Ошибка продажи карточки.");
  }
});

// ЕЖЕДНЕВНАЯ НАГРАДА.
bot.command("daily", async ctx => {
  try {
    await getProfile(ctx.from);

    const { data, error } = await db.rpc("claim_wiget_daily", {
      p_user_id: ctx.from.id
    });

    if (error) throw error;

    const reward = Array.isArray(data) ? data[0] : data;

    await ctx.reply(
      `ЕЖЕДНЕВНАЯ НАГРАДА\n\n` +
      `Получено: ${formatNumber(reward.reward)} викоинов\n` +
      `Баланс: ${formatNumber(reward.new_balance)} викоинов\n` +
      `Также получено: 25 XP`
    );
  } catch (error) {
    console.error(error);
    await ctx.reply(error.message?.includes("Награда уже получена")
      ? "Ты уже забрал ежедневную награду. Попробуй через 24 часа."
      : "Не удалось получить награду.");
  }
});

// МАГАЗИН.
bot.command("shop", async ctx => {
  try {
    const today = new Date().toISOString().slice(0, 10);

    const { data, error } = await db
      .from("daily_shop")
      .select("id,phone_name,rarity,price,stock")
      .eq("shop_date", today)
      .gt("stock", 0)
      .order("price", { ascending: true });

    if (error) throw error;

    if (!data?.length) {
      return ctx.reply("Сегодня магазин пуст.");
    }

    const lines = data.map(item =>
      `ID: ${item.id}\n` +
      `${item.phone_name}\n` +
      `Редкость: ${item.rarity}\n` +
      `Цена: ${formatNumber(item.price)} викоинов\n` +
      `Осталось: ${item.stock}`
    );

    await ctx.reply(
      `ЕЖЕДНЕВНЫЙ МАГАЗИН\n\n` +
      lines.join("\n\n") +
      `\n\nПокупка: /buyshop ID`
    );
  } catch (error) {
    console.error(error);
    await ctx.reply("Ошибка загрузки магазина.");
  }
});

// ПОКУПКА В МАГАЗИНЕ.
bot.command("buyshop", async ctx => {
  try {
    const id = Number.parseInt(ctx.match, 10);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return ctx.reply("Использование: /buyshop ID");
    }

    await getProfile(ctx.from);

    const { data, error } = await db.rpc("buy_daily_shop_item", {
      p_user_id: ctx.from.id,
      p_shop_id: id
    });

    if (error) throw error;

    const result = Array.isArray(data) ? data[0] : data;

    await ctx.reply(
      `Покупка успешна!\n` +
      `Карточка: ${result.phone_name}\n` +
      `Баланс: ${formatNumber(result.new_balance)} викоинов`
    );
  } catch (error) {
    console.error(error);
    await ctx.reply(error.message || "Не удалось купить товар.");
  }
});

// РЫНОК.
bot.command("market", async ctx => {
  try {
    const { data, error } = await db
      .from("market_listings")
      .select("id,phone_name,rarity,price,seller_id")
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(15);

    if (error) throw error;

    if (!data?.length) {
      return ctx.reply("На рынке пока нет карточек.");
    }

    const lines = data.map(item =>
      `Лот #${item.id}\n` +
      `${item.phone_name}\n` +
      `Редкость: ${item.rarity}\n` +
      `Цена: ${formatNumber(item.price)} викоинов\n` +
      `Продавец: ${item.seller_id}`
    );

    await ctx.reply(
      `РЫНОК WIGET\n\n` +
      lines.join("\n\n") +
      `\n\nПокупка: /buy ID`
    );
  } catch (error) {
    console.error(error);
    await ctx.reply("Ошибка загрузки рынка.");
  }
});

// ВЫСТАВЛЕНИЕ КАРТОЧКИ НА РЫНОК.
bot.command("list", async ctx => {
  try {
    const args = ctx.match.trim().split(/\s+/);
    const cardId = Number.parseInt(args[0], 10);
    const price = Number.parseInt(args[1], 10);

    if (
      !Number.isSafeInteger(cardId) ||
      !Number.isSafeInteger(price) ||
      cardId <= 0 ||
      price <= 0 ||
      price > 100000000
    ) {
      return ctx.reply("Использование: /list ID ЦЕНА\nНапример: /list 153 500");
    }

    const { data: card, error: cardError } = await db
      .from("inventory")
      .select("id,user_id,phone_name,rarity,price")
      .eq("id", cardId)
      .eq("user_id", ctx.from.id)
      .maybeSingle();

    if (cardError) throw cardError;

    if (!card) {
      return ctx.reply("Карточка не найдена в твоём инвентаре.");
    }

    const { data: existing, error: existingError } = await db
      .from("market_listings")
      .select("id")
      .eq("inventory_id", cardId)
      .eq("status", "active")
      .maybeSingle();

    if (existingError) throw existingError;

    if (existing) {
      return ctx.reply("Эта карточка уже выставлена на рынок.");
    }

    const { error: listingError } = await db
      .from("market_listings")
      .insert({
        seller_id: ctx.from.id,
        inventory_id: card.id,
        phone_name: card.phone_name,
        rarity: card.rarity,
        price,
        status: "active"
      });

    if (listingError) throw listingError;

    const { error: deleteError } = await db
      .from("inventory")
      .delete()
      .eq("id", cardId)
      .eq("user_id", ctx.from.id);

    if (deleteError) throw deleteError;

    await ctx.reply(
      `Карточка выставлена на рынок!\n\n` +
      `${card.phone_name}\n` +
      `Цена: ${formatNumber(price)} викоинов`
    );
  } catch (error) {
    console.error(error);
    await ctx.reply("Ошибка выставления карточки.");
  }
});

// ПОКУПКА ЛОТА.
bot.command("buy", async ctx => {
  try {
    const id = Number.parseInt(ctx.match, 10);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return ctx.reply("Использование: /buy ID");
    }

    await getProfile(ctx.from);

    const { data, error } = await db.rpc("buy_market_listing", {
      p_buyer_id: ctx.from.id,
      p_listing_id: id
    });

    if (error) throw error;

    const result = Array.isArray(data) ? data[0] : data;

    await ctx.reply(
      `Лот куплен!\n\n` +
      `Карточка: ${result.phone_name}\n` +
      `Оплачено: ${formatNumber(result.paid)} викоинов\n` +
      `Баланс: ${formatNumber(result.new_balance)} викоинов`
    );
  } catch (error) {
    console.error(error);
    await ctx.reply(error.message || "Не удалось купить лот.");
  }
});

// СНЯТИЕ ЛОТА С РЫНКА.
bot.command("unlist", async ctx => {
  try {
    const id = Number.parseInt(ctx.match, 10);

    if (!Number.isSafeInteger(id) || id <= 0) {
      return ctx.reply("Использование: /unlist ID");
    }

    const { data: listing, error: findError } = await db
      .from("market_listings")
      .select("id,inventory_id,phone_name")
      .eq("id", id)
      .eq("seller_id", ctx.from.id)
      .eq("status", "active")
      .maybeSingle();

    if (findError) throw findError;

    if (!listing) {
      return ctx.reply("Активный лот не найден.");
    }

    const { error: insertError } = await db
      .from("inventory")
      .insert({
        id: listing.inventory_id,
        user_id: ctx.from.id,
        phone_name: listing.phone_name,
        rarity: "Обычная",
        price: 10
      });

    if (insertError) throw insertError;

    const { error: updateError } = await db
      .from("market_listings")
      .update({ status: "cancelled" })
      .eq("id", id)
      .eq("seller_id", ctx.from.id);

    if (updateError) throw updateError;

    await ctx.reply("Лот снят. Карточка возвращена в инвентарь.");
  } catch (error) {
    console.error(error);
    await ctx.reply("Не удалось снять лот.");
  }
});

// КОЛЛЕКЦИЯ.
bot.command("collection", async ctx => {
  try {
    const { data, error } = await db
      .from("inventory")
      .select("phone_name,rarity")
      .eq("user_id", ctx.from.id);

    if (error) throw error;

    if (!data?.length) {
      return ctx.reply("Коллекция пока пуста.");
    }

    const grouped = {};

    for (const card of data) {
      const key = card.phone_name;
      grouped[key] = (grouped[key] || 0) + 1;
    }

    const lines = Object.entries(grouped)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 50)
      .map(([name, count]) => `${name} x${count}`);

    await ctx.reply(
      `ТВОЯ КОЛЛЕКЦИЯ\n\n` +
      `Всего карточек: ${data.length}\n` +
      `Разных моделей: ${Object.keys(grouped).length}\n\n` +
      lines.join("\n")
    );
  } catch (error) {
    console.error(error);
    await ctx.reply("Ошибка загрузки коллекции.");
  }
});

// ДОСТИЖЕНИЯ.
bot.command("achievements", async ctx => {
  try {
    const { data, error } = await db
      .from("player_achievements")
      .select("achievement_code,unlocked_at")
      .eq("telegram_id", ctx.from.id)
      .order("unlocked_at", { ascending: true });

    if (error) throw error;

    const unlocked = new Set(
      (data || []).map(item => item.achievement_code)
    );

    const lines = ACHIEVEMENTS.map(item => {
      const status = unlocked.has(item.code) ? "Получено" : "Не получено";
      return `${status}\n${item.title}\n${item.description}`;
    });

    await ctx.reply(
      `ДОСТИЖЕНИЯ WIGET\n\n${lines.join("\n\n")}`
    );
  } catch (error) {
    console.error(error);
    await ctx.reply("Ошибка загрузки достижений.");
  }
});

// АКТИВНЫЕ СОБЫТИЯ.
bot.command("event", async ctx => {
  try {
    const now = new Date().toISOString();

    const { data, error } = await db
      .from("game_events")
      .select("id,title,description,starts_at,ends_at,reward_vicoin")
      .eq("active", true)
      .lte("starts_at", now)
      .gte("ends_at", now)
      .order("starts_at", { ascending: true });

    if (error) throw error;

    if (!data?.length) {
      return ctx.reply("Сейчас активных событий нет.");
    }

    const lines = data.map(item =>
      `${item.title}\n` +
      `${item.description}\n` +
      `Награда: ${formatNumber(item.reward_vicoin)} викоинов`
    );

    await ctx.reply(
      `СОБЫТИЯ WIGET\n\n${lines.join("\n\n")}`
    );
  } catch (error) {
    console.error(error);
    await ctx.reply("Ошибка загрузки событий.");
  }
});

// ТОП ИГРОКОВ.
bot.command("top", async ctx => {
  try {
    const { data, error } = await db
      .from("profiles")
      .select("telegram_id,username,cards,vicoin,level,xp")
      .order("xp", { ascending: false })
      .limit(10);

    if (error) throw error;

    if (!data?.length) {
      return ctx.reply("Рейтинг пока пуст.");
    }

    const lines = data.map((player, index) =>
      `${index + 1}. ${player.username || "Игрок"}\n` +
      `Уровень: ${player.level || 1}\n` +
      `Опыт: ${formatNumber(player.xp)} XP\n` +
      `Карточки: ${formatNumber(player.cards)}`
    ));

    await ctx.reply(
      `ТОП ИГРОКОВ WIGET\n\n${lines.join("\n\n")}`
    );
  } catch (error) {
    console.error(error);
    await ctx.reply("Ошибка загрузки рейтинга.");
  }
});

// ОБРАБОТКА ОШИБОК.
bot.catch(error => {
  console.error("Ошибка Telegram-бота:", error);
});

// ЗАПУСК.
bot.start();

console.log("Wiget 2.0 запущен");
