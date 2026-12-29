import React from 'react';
import { PolicyPage, PolicySection } from '../src/components/PolicyPage';

const SECTIONS: PolicySection[] = [
  {
    title: 'Topladığımız bilgiler',
    body: [
      [
        'Hesap: adınız, e-posta adresiniz ve isterseniz telefon numaranız, profil fotoğrafınız ve konumunuz. Şifreniz okunamayacak biçimde, özetlenerek saklanır.',
        'İlanlar: yazdığınız metinler, fiyat, fotoğraflar, hikâye videoları ve ilanın konumu.',
        'Yazışmalar ve işlemler: mesajlar, sorular, fiyat teklifleri, satın alma talepleri, kayıtlı aramalar, değerlendirmeler, favoriler, engellemeler ve şikâyetler.',
        'Teknik bilgiler: IP adresiniz çok sayıda deneme yapılmasını önlemek için kısa süreliğine kullanılır. Uygulamada bildirimlere izin verirseniz cihazınızın bildirim anahtarı kaydedilir.',
      ],
    ],
  },
  {
    title: 'Konum',
    body: [
      'Konumunuz yalnızca siz konum düğmesine basıp izin verirseniz alınır. İlanda kayıtlı kesin konumu başkaları göremez, onlara yalnızca il ve ilçe gösterilir. Haritada da ilanlar ilçe düzeyinde görünür.',
    ],
  },
  {
    title: 'Kimler ne görür?',
    body: [
      'İlanlarınız, sorularınız, adınız, profil fotoğrafınız, profilinizdeki il ve ilçe ile aldığınız değerlendirmeler siteye giren herkese açıktır. E-posta adresiniz ve telefon numaranız diğer kullanıcılara gösterilmez.',
      'Mesajları ve fiyat tekliflerini yalnızca yazışan iki kişi görür. Mesajlar uçtan uca şifreli değildir.',
      'Şikâyet edilen ilanları ve şikâyet eden kişinin adını site yöneticisi görür.',
    ],
  },
  {
    title: 'Kullandığımız hizmetler',
    body: [
      'Bilgilerinizi satmayız ve reklam için kullanmayız. Sitenin çalışması için şu hizmetler devreye girer:',
      [
        'Hostinger: site, veritabanı ve yüklenen dosyalar burada tutulur.',
        'Cloudflare: siteye gelen bağlantılar buradan geçer.',
        'Expo ve Google: telefon uygulamasında bildirim açıksa bildirimin başlığı ve kısa metni bu hizmetlerle iletilir.',
        'PayTR: ilan öne çıkarma ödemesi açılırsa ödeme PayTR sayfasında yapılır. Kart bilgileriniz bize ulaşmaz.',
      ],
    ],
  },
  {
    title: 'Tarayıcınızda saklananlar',
    body: [
      'Oturumunuzun açık kalması için giriş anahtarınız ve profil bilgileriniz cihazınızda saklanır. Çıkış yaptığınızda silinir. Elden reklam ya da izleme çerezi kullanmaz.',
    ],
  },
  {
    title: 'Ne kadar saklanır?',
    body: [
      'Bilgileriniz hesabınız açık olduğu sürece saklanır. Hikâye videoları 24 saat sonra yayından kalkar ve silinir.',
      'Hesabınızı Profil, Hesap ayarları bölümünden silebilirsiniz. Hesabınızla birlikte ilanlarınız, mesajlarınız, değerlendirmeleriniz ve yüklediğiniz dosyalar da silinir. Bu işlem geri alınamaz. Hizmet sağlayıcıların yedeklerinden silinmesi biraz daha sürebilir.',
    ],
  },
];

export default function PrivacyScreen() {
  return <PolicyPage title="Gizlilik politikası" sections={SECTIONS} />;
}
