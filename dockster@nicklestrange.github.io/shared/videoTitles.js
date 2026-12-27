// SPDX-License-Identifier: GPL-2.0-or-later
//
// How browsers call the little window they take a video out into. Nothing else tells it from their other windows, and
// it is called so in the browser's own language: these are Firefox's and Chromium's, without hyphens and capitals.

const TITLES =
    new Set(('aslaɣ n uvidyu|attēls attēlā|beeld in beeld|bideoa beste leiho batean|bild i bild|bild im bild|bilde i bilde|bildo en bildo|' +
        'billede i billede|dealbh am broinn deilbh|ecrã no ecrã|figurë brenda figurës|gambar dalam gambar|görüntü içinde görüntü|hình trong hình|' +
        'imachen sobre imachen|imagen en imagen|imagine in imagine|imagine în imagine|imatge sobre imatge|imaxe en imaxe|imaxe sobre imaxe|' +
        'immàgine subra immàgine|incrustation vidéo|integreret billede|kuva kuvassa|kép a képben|llun mewn llun|maletg en maletg|' +
        'mode pip (picture in picture)|mynd í mynd|obraz v obraze|obraz w obrazie|pantalla en pantalla|pencere içinde pencere|picha ndani ya picha|' +
        'pictiúr i bpictiúr|pictur in pictur|picture in picture|pilt pildis|pip 모드|prent in prent|sa ni\'io\' riña sa ni\'io\'|scherm in scherm|' +
        'skeudenn ouzh skeudenn|slika u slici|slika v sliki|tasvir ustida tasvir|vaizdas vaizde|vidèo incrustada|vídeo em janela flutuante|' +
        'wobraz we wobrazu|ôbroz w ôbrazie|şəkil içində şəkil|şəkildə şəkil|εικόνα εντός εικόνας|выява ў выяве|дэлгэцэн доторх дэлгэц|' +
        'зображення в зображенні|картина в картината|картинка в картинке|картинка в картинці|расм дар расм|слика во слика|слика у слици|' +
        'суреттегі сурет|նկարը նկարում|תמונה בתוך תמונה|تصویر در تصویر|تصویر میں تصویر|تصویر وِچ تصویر|تصویردرتصویر|فديو معترِض|نافذة ضمن النافذة|' +
        'चित्रात चित्र|पिक्चर इन पिक्चर|पिक्चर में पिक्चर|ছবির মধ্যে ছবি|ਤਸਵੀਰ ਚ ਤਸਵੀਰ|ચિત્રમાં ચિત્ર|பிக்ச்சர் இன் பிக்ச்சர்|చిత్రంలో చిత్రం|' +
        'ಚಿತ್ರದಲ್ಲಿ ಚಿತ್ರ|ചിത്രത്തിനുള്ളിലെ ചിത്രം|පින්තූරය තුළ පින්තූරය|රූපයෙන් රූපයට|การแสดงภาพซ้อนภาพ|ภาพซ้อนภาพ|ສະແດງຜົນຊ້ອນກັນ|' +
        'နှစ်ခုထပ်၍ကြည့်ခြင်း|ရုပ်ပုံ ထဲမှ ရုပ်ပုံ|გამოსახულება გამოსახულებაში|ეკრანი ეკრანში|በሥዕል ውስጥ ሥዕል|រូបក្នុងរូប|ᱪᱤᱛᱟᱹᱨᱼᱵᱷᱤᱛᱨᱤᱼᱪᱤᱛᱟᱹᱨ|' +
        'ピクチャー イン ピクチャー|ピクチャーインピクチャー|子母畫面|画中画|화면 속 화면').split('|'));

export function isVideoTitle(title) {
    return TITLES.has((title ?? '').replace(/[\s\u200b\-\u2011-\u2013]+/g, ' ').trim().toLowerCase());
}
