require('dotenv').config();
const { Client, GatewayIntentBits } = require('discord.js');
const Groq = require('groq-sdk');
const { aiConfig, discordConfig } = require('./config');

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ]
});

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
const cooldowns = new Set();
const userHistory = new Map();

client.once('ready', () => {
    console.log(`bot Aktif: ${client.user.tag}`);
});

client.on('messageCreate', async (message) => {
    if (message.author.bot) return;
    if (!discordConfig.allowedChannels.includes(message.channel.id)) return;

    if (cooldowns.has(message.author.id)) {
        return;
    }

    const userId = message.author.id;
    let history = userHistory.get(userId) || [];

    if (history.length > 0 && history[history.length - 1].content === message.content) {
        await message.reply("Pertanyaannya sudah dijawab di atas ya kak, jangan di-spam. Coba baca lagi ;)");
        return;
    }

    try {
        cooldowns.add(userId);
        setTimeout(() => cooldowns.delete(userId), discordConfig.cooldown);

        const chatCompletion = await groq.chat.completions.create({
            messages: [
                { role: "system", content: aiConfig.systemPrompt },
                ...history,
                { role: "user", content: message.content }
            ],
            model: aiConfig.model,
        });

        const reply = chatCompletion.choices[0]?.message?.content;

        if (reply) {
            await message.reply(reply);
            
            history.push({ role: "user", content: message.content });
            history.push({ role: "assistant", content: reply });
            
            if (history.length > discordConfig.maxHistory * 2) {
                history = history.slice(-discordConfig.maxHistory * 2);
            }
            userHistory.set(userId, history);
        }

    } catch (error) {
        if (error.status === 429) {
            console.log("API Limit kena spam!");
        } else {
            console.error(error);
        }
    }
});

client.login(process.env.DISCORD_TOKEN);