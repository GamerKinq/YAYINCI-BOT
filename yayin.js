const { Client, GatewayIntentBits, EmbedBuilder, ActivityType, Events, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { joinVoiceChannel } = require('@discordjs/voice');
const puppeteer = require('puppeteer');
const Parser = require('rss-parser');
const fs = require('fs');
const parser = new Parser();

const client = new Client({ 
    intents: [
        GatewayIntentBits.Guilds, 
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildPresences
    ] 
});

// --- AYARLAR ---
const CONFIG = {
    token: 'BOT-TOKEN', 
    kanalId: 'DUYURU KANALI', // Duyuru Kanalı
    sesKanalId: 'SES ID', // Botun gireceği ses kanalı
    prefix: '!',
    anaKanal: 'gamerkinq', // Ana Kick kanalın
    sahipId: 'SAHIP ID', // Senin ID'n (Oyun takibi için)
    youtubeId: 'YOUTUBE ID',
    instaRss: 'https://rss.app/feeds/kFh4VQ9jbw4PcFrm.xml'
};

// --- VERİTABANI ---
const dbFile = './database.json';
let db = { kanallar: [CONFIG.anaKanal], lastVid: "", lastInsta: "", sonMesajId: null };
if (fs.existsSync(dbFile)) db = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
else fs.writeFileSync(dbFile, JSON.stringify(db, null, 4));

let yayindaOlanlar = new Set();
let botYayindaMi = false;
let suAnkiOyun = "YAYINCI ISMI Yayınlarını";

// --- SES BAĞLANTISI ---
function seseBaglan() {
    const channel = client.channels.cache.get(CONFIG.sesKanalId);
    if (!channel) return console.log(`\x1b[31m[SES HATA]\x1b[0m Kanal bulunamadı! ID: ${CONFIG.sesKanalId}`);

    try {
        joinVoiceChannel({
            channelId: channel.id,
            guildId: channel.guild.id,
            adapterCreator: channel.guild.voiceAdapterCreator,
            selfDeaf: false,
            selfMute: true
        });
        console.log(`\x1b[34m[SES]\x1b[0m ${channel.name} kanalına başarıyla giriş yapıldı.`);
    } catch (e) {
        console.log(`\x1b[31m[SES HATA]\x1b[0m ${e.message}`);
    }
}

// --- DURUM GÜNCELLEME (MOR TIK) ---
function statusGuncelle() {
    client.user.setPresence({
        activities: [{
            name: botYayindaMi ? `🔴 CANLI: ${suAnkiOyun}` : suAnkiOyun,
            type: botYayindaMi ? ActivityType.Streaming : ActivityType.Watching,
            url: `YAYIN URL` 
        }],
        status: botYayindaMi ? 'online' : 'idle'
    });
}

// --- BOT AÇILIŞ EKRANI ---
client.once(Events.ClientReady, (c) => {
    console.clear();
    console.log(`\x1b[32m%s\x1b[0m`, `
   █████████                                                █████   ████  ███                     
  ███░░░░░███                                              ░░███   ███░  ░░░                      
 ███     ░░░   ██████   █████████████    ██████  ████████  ░███  ███     ████  ████████    ████████
░███           ░░░░░███ ░░███░░███░░███  ███░░███░░███░░███ ░███████     ░░███ ░░███░░███  ███░░███ 
░███    █████  ███████  ░███ ░███ ░███ ░███████  ░███ ░░░  ░███░░███     ░███  ░███ ░███ ░███ ░███ 
░░███  ░░███  ███░░███  ░███ ░███ ░███ ░███░░░   ░███      ░███ ░░███    ░███  ░███ ░███ ░███ ░███ 
 ░░█████████ ░░████████ █████░███ █████░░██████  █████     █████ ░░████ █████ ████ █████░░███████ 
  ░░░░░░░░░   ░░░░░░░░ ░░░░░ ░░░ ░░░░░  ░░░░░░  ░░░░░     ░░░░░   ░░░░ ░░░░░ ░░░░ ░░░░░  ░░░░░███ 
                                                                                         ░███ 
                                                                                         █████
    `);
    console.log(`\x1b[33m[SİSTEM]\x1b[0m Giriş Başarılı: ${c.user.tag}`);
    
    seseBaglan(); // Açılışta sese girer
    statusGuncelle();
    
    checkKick(); 
    setInterval(checkKick, 60000); 
    checkSocial();
    setInterval(checkSocial, 300000);
});

// --- SENİN OYUNUNU YAKALAMA ---
client.on(Events.PresenceUpdate, (oldP, newP) => {
    if (newP?.userId !== CONFIG.sahipId) return; 
    const activity = newP.activities.find(a => a.type === ActivityType.Playing);
    suAnkiOyun = activity ? activity.name : "YAYINCI ISMI Yayınlarını İzlemek İçin Asagıdan İzle Tıkla";
    statusGuncelle();
});

// --- KICK KONTROL (ANTI-403) ---
async function checkKick() {
    let browser;
    try {
        browser = await puppeteer.launch({ headless: "new", args: ['--no-sandbox', '--disable-setuid-sandbox'] });
        const page = await browser.newPage();
        await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');

        for (const user of db.kanallar) {
            try {
                await page.goto(`https://kick.com/api/v1/channels/${user}`, { waitUntil: 'networkidle2', timeout: 25000 });
                const content = await page.evaluate(() => document.querySelector('body').innerText);
                const data = JSON.parse(content);
                const isLive = data.livestream && data.livestream.is_live;

                if (user.toLowerCase() === CONFIG.anaKanal.toLowerCase()) {
                    if (isLive !== botYayindaMi) {
                        botYayindaMi = isLive;
                        statusGuncelle();
                    }
                }

                if (isLive && !yayindaOlanlar.has(user)) {
                    const oyun = data.livestream.categories[0]?.name || "Kategori Yok";
                    await duyuruGonder('Kick', `https://kick.com/${user}`, '#00E701', data.livestream.thumbnail.url, user, oyun);
                    yayindaOlanlar.add(user);
                } else if (!isLive) {
                    yayindaOlanlar.delete(user);
                }
            } catch (e) {}
        }
    } catch (e) {} finally { if (browser) await browser.close(); }
}

// --- PROFESYONEL DUYURU VE TEMİZLİK ---
async function duyuruGonder(plat, link, color, img, user, detail) {
    try {
        const chan = await client.channels.fetch(CONFIG.kanalId);
        
        // --- ESKİ MESAJI TEMİZLE ---
        if (db.sonMesajId) {
            try {
                const eski = await chan.messages.fetch(db.sonMesajId);
                if (eski) await eski.delete();
            } catch (err) {}
        }

        const isKick = plat.toLowerCase() === 'kick';
        const platIcon = isKick ? '🟢' : (plat.toLowerCase() === 'youtube' ? '🔴' : '📸');
        const brandColor = isKick ? '#53fc18' : (plat.toLowerCase() === 'youtube' ? '#ff0000' : '#e1306c');

        // --- PROFESYONEL EMBED TASARIMI ---
        const embed = new EmbedBuilder()
            .setColor(brandColor)
            .setAuthor({ 
                name: `${user.toUpperCase()} | CANLI YAYIN BİLDİRİMİ`, 
                iconURL: 'https://i.imgur.com/wSTFk9X.png', // Varsa kendi logonun linkini buraya koy
                url: link 
            })
            .setTitle(`${platIcon} ${user} şu an ${plat} üzerinde yayında!`)
            .setURL(link)
            .setDescription(
                `**YAYINCI ISMI** topluluğu toplandık, seni bekliyoruz! Yayına katılarak destek olabilir ve sohbete dahil olabilirsin.\n\n` +
                `**` + `━`.repeat(25) + `**` // Şık bir ayırıcı çizgi
            )
            .addFields(
                { 
                    name: '📡 Platform', 
                    value: `> **${plat.toUpperCase()}**`, 
                    inline: true 
                },
                { 
                    name: '🎮 Oynanan', 
                    value: `> **${detail}**`, 
                    inline: true 
                },
                { 
                    name: '⏰ Yayın Süresi', 
                    value: `> <t:${Math.floor(Date.now() / 1000)}:R>`, 
                    inline: true 
                },
                { 
                    name: '🔗 Hızlı Bağlantı', 
                    value: `[**YAYINA GİTMEK İÇİN TIKLA**](${link})`, 
                    inline: false 
                }
            )
            .setTimestamp()
            .setFooter({ 
                text: `YAYINCI ISMI Özel Takip Sistemi • Kesintisiz Hizmet`, 
                iconURL: client.user.displayAvatarURL() 
            });

        // Görsel varsa geniş banner, yoksa sağ üst thumbnail
        if (img) {
            embed.setImage(img);
        } else {
            embed.setThumbnail(client.user.displayAvatarURL());
        }

        // --- ETKİLEŞİMLİ BUTONLAR ---
        const buttons = new ActionRowBuilder().addComponents(
            new ButtonBuilder()
                .setLabel(`${plat} Yayınına Katıl`)
                .setStyle(ButtonStyle.Link)
                .setURL(link)
                .setEmoji(isKick ? '💚' : '❤️'),
            new ButtonBuilder()
                .setLabel('Instagram')
                .setStyle(ButtonStyle.Link)
                .setURL('INSTAGRAM LINK')
                .setEmoji('📸'),
            new ButtonBuilder()
                .setLabel('YouTube')
                .setStyle(ButtonStyle.Link)
                .setURL(`https://youtube.com/channel/${CONFIG.youtubeId}`)
                .setEmoji('📺')
        );

        const yeniMesaj = await chan.send({ 
            content: `⭐ **YAYINCI ISMI** yayına girdi! @everyone`, 
            embeds: [embed], 
            components: [buttons] 
        });

        db.sonMesajId = yeniMesaj.id;
        fs.writeFileSync(dbFile, JSON.stringify(db, null, 4));
        
    } catch (e) { console.log("Duyuru hatası: " + e.message); }
}
// --- SOSYAL MEDYA KONTROL ---
async function checkSocial() {
    try {
        const yt = await parser.parseURL(`https://www.youtube.com/feeds/videos.xml?channel_id=${CONFIG.youtubeId}`);
        if (yt.items.length > 0 && db.lastVid !== yt.items[0].id) {
            if (db.lastVid !== "") await duyuruGonder('YouTube', yt.items[0].link, '#FF0000', null, yt.items[0].author, "Yeni Video");
            db.lastVid = yt.items[0].id;
        }
        const ig = await parser.parseURL(CONFIG.instaRss);
        if (ig.items.length > 0 && db.lastInsta !== ig.items[0].id) {
            if (db.lastInsta !== "") await duyuruGonder('Instagram', ig.items[0].link, '#E1306C', null, 'YAYINCI ISMI', "Yeni Post");
            db.lastInsta = ig.items[0].id;
        }
        fs.writeFileSync(dbFile, JSON.stringify(db, null, 4));
    } catch (e) {}
}

// --- KOMUTLAR ---
// --- YÖNETİM KOMUTLARI (GÜNCELLENDİ) ---
client.on(Events.MessageCreate, async (m) => {
    // Botun kendi mesajlarını veya prefixsiz mesajları görmezden gel
    if (m.author.bot) return;
    if (!m.content.startsWith(CONFIG.prefix)) return;

    const args = m.content.slice(CONFIG.prefix.length).trim().split(/ +/);
    const cmd = args.shift().toLowerCase();
    
    console.log(`\x1b[33m[KOMUT]\x1b[0m ${m.author.tag} tarafından kullanıldı: ${cmd}`);

    if (cmd === 'ekle') {
        const k = args[0]?.toLowerCase();
        if (!k) return m.reply("❌ Lütfen bir kullanıcı adı belirtin! Örn: `!ekle gamerkinq`").catch(console.error);
        
        if (!db.kanallar.includes(k)) {
            db.kanallar.push(k);
            fs.writeFileSync(dbFile, JSON.stringify(db, null, 4));
            m.reply(`✅ **${k}** başarıyla listeye eklendi.`).catch(console.error);
        } else {
            m.reply(`⚠️ **${k}** zaten listede var.`).catch(console.error);
        }
    }

    if (cmd === 'çıkar' || cmd === 'cikar') {
        const k = args[0]?.toLowerCase();
        if (!k) return m.reply("❌ Lütfen bir kullanıcı adı belirtin!").catch(console.error);
        
        if (db.kanallar.includes(k)) {
            db.kanallar = db.kanallar.filter(x => x !== k);
            fs.writeFileSync(dbFile, JSON.stringify(db, null, 4));
            m.reply(`🗑️ **${k}** listeden silindi.`).catch(console.error);
        } else {
            m.reply(`⚠️ **${k}** zaten listede yok.`).catch(console.error);
        }
    }

    if (cmd === 'liste' || cmd === 'list') {
        const liste = db.kanallar.length > 0 ? db.kanallar.join(', ') : "Liste boş.";
        m.reply(`📋 **Takip Edilen Kanallar:**\n\`${liste}\``).catch(console.error);
    }
    
    // Test komutu (Botun çalışıp çalışmadığını anlamak için)
    if (cmd === 'ping') {
        m.reply(`🏓 Pong! Gecikme: **${client.ws.ping}ms**`).catch(console.error);
    }
});

client.login(CONFIG.token);