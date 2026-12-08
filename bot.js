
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

// Пользователь без ограничения по времени
const NO_COOLDOWN_USER_IDS = new Set(["8533114483"]);

const server = createServer((req, res) => {
  if (req.url === "/healthz") {
    res.writeHead(200, { "Content-Type": "application/json" });
    return res.end(JSON.stringify({ ok: true, service: "Wiget" }));
  }

  res.writeHead(404);
  res.end("Not found");
});

server.listen(process.env.PORT || 3000, "0.0.0.0");

bot.command("start", async (ctx) => {
  await ctx.reply(
    "Wiget запущен!\n\n" +
    "/profile , профиль\n" +
    "/tcard , получить карточку\n" +
    "/top , рейтинг"
  );
});

bot.command("profile", async (ctx) => {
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
        cards: 0
      });

    if (insertError) {
      console.error(insertError);
      return ctx.reply("Не удалось создать профиль.");
    }

    return ctx.reply("Профиль создан. Карточек: 0");
  }

  await ctx.reply(
    `Профиль: ${data.username}\nКарточек: ${data.cards}`
  );
});

bot.command("tcard", async (ctx) => {
  const user = ctx.from;
  const hasNoCooldown = NO_COOLDOWN_USER_IDS.has(String(user.id));

  const { data: profile, error } = await db
    .from("profiles")
    .select("*")
    .eq("telegram_id", user.id)
    .maybeSingle();

  if (error) {
    console.error(error);
    return ctx.reply("Ошибка базы данных.");
  }

  if (!hasNoCooldown && profile?.last_card_at) {
    const elapsed =
      Date.now() - new Date(profile.last_card_at).getTime();

    const remaining = 3600000 - elapsed;

    if (remaining > 0) {
      return ctx.reply(
        `Подожди ${Math.ceil(remaining / 60000)} минут.`
      );
    }
  }

  const phones = [
    "Nokia Lumia 950",
    "Nokia Lumia 640",
    "Samsung Galaxy A50",
    "iPhone SE 2016",
    "Google Pixel 4a",
    "Redmi Note 8"
  ];

  const phone = phones[
    Math.floor(Math.random() * phones.length)
  ];

  const newCards = (profile?.cards || 0) + 1;

  const { error: saveError } = await db
    .from("profiles")
    .upsert({
      telegram_id: user.id,
      username: user.username || user.first_name,
      cards: newCards,
      last_card_at: new Date().toISOString()
    }, {
      onConflict: "telegram_id"
    });

  if (saveError) {
    console.error(saveError);
    return ctx.reply("Не удалось сохранить карточку.");
  }

  await ctx.reply(
    `Твоя карточка:\n📱 ${phone}\n` +
    `Всего карточек: ${newCards}`
  );
});

bot.command("top", async (ctx) => {
  const { data, error } = await db
    .from("profiles")
    .select("username,cards")
    .order("cards", { ascending: false })
    .limit(10);

  if (error) {
    console.error(error);
    return ctx.reply("Ошибка рейтинга.");
  }

  if (!data?.length) {
    return ctx.reply("Рейтинг пока пуст.");
  }

  const result = data.map((item, index) =>
    `${index + 1}. ${item.username} , ${item.cards}`
  );

  await ctx.reply("Топ игроков:\n" + result.join("\n"));
});

bot.catch((error) => {
  console.error("Bot error:", error);
});

bot.start();
console.log("Wiget запущен");
