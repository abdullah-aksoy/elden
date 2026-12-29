import React from 'react';
import { PolicyPage, PolicySection } from '../src/components/PolicyPage';

const SECTIONS: PolicySection[] = [
  {
    title: 'Veri sorumlusu',
    body: [
      'Bu metin, 6698 sayılı Kişisel Verilerin Korunması Kanunu’nun (KVKK) 10. maddesi kapsamında hazırlanmıştır. Veri sorumlusu, elden.aaksoy.com sitesini ve Elden uygulamasını ödev projesi olarak geliştiren kişidir.',
    ],
  },
  {
    title: 'İşlenen kişisel veriler',
    body: [
      [
        'Kimlik ve iletişim: ad, e-posta, isteğe bağlı telefon numarası.',
        'Görsel: profil fotoğrafı, ilan fotoğrafları ve hikâye videoları.',
        'Konum: seçtiğiniz il ve ilçe, izin verirseniz cihaz konumu.',
        'İşlem: ilanlar, mesajlar, sorular, fiyat teklifleri, satın alma talepleri, kayıtlı aramalar, değerlendirmeler, favoriler ve şikâyetler.',
        'İşlem güvenliği: IP adresi, oturum bilgisi, şifrenin özeti ve bildirim anahtarı.',
      ],
    ],
  },
  {
    title: 'Amaç ve hukuki sebep',
    body: [
      'Verileriniz, KVKK’nın 5. maddesindeki şu sebeplere dayanarak işlenir:',
      [
        'Sözleşmenin kurulması ve yürütülmesi: hesabınızı açmak, ilanınızı yayınlamak, alıcı ile satıcıyı görüştürmek, satış ve ödeme adımlarını yürütmek.',
        'Meşru menfaat: siteyi kötüye kullanıma karşı korumak ve şikâyetleri incelemek.',
        'Açık rıza: cihaz konumunuz ve telefon bildirimleri. İkisi de siz izin vermedikçe kullanılmaz, izni cihaz ayarlarından geri alabilirsiniz.',
      ],
    ],
  },
  {
    title: 'Toplama yöntemi',
    body: ['Veriler, siteyi ve uygulamayı kullanırken doldurduğunuz formlar ve cihazınızın gönderdiği bağlantı bilgileri yoluyla elektronik ortamda toplanır.'],
  },
  {
    title: 'Aktarım',
    body: [
      'Verileriniz sitenin çalışması amacıyla barındırma (Hostinger), bağlantı güvenliği (Cloudflare), telefon bildirimi (Expo ve Google) ve ödeme (PayTR) hizmetlerine, işin gerektirdiği ölçüde aktarılır. Bu hizmetlerden bazılarının sunucuları yurt dışındadır. Yasal olarak zorunlu olduğunda yetkili kurumlarla da paylaşılabilir.',
    ],
  },
  {
    title: 'Haklarınız',
    body: [
      'KVKK’nın 11. maddesine göre şunları isteyebilirsiniz:',
      [
        'Verilerinizin işlenip işlenmediğini, işlendiyse amacını ve amaca uygun kullanılıp kullanılmadığını öğrenmek.',
        'Verilerinizin yurt içinde ya da yurt dışında kimlere aktarıldığını bilmek.',
        'Eksik ya da yanlış verilerin düzeltilmesini, şartları oluştuğunda silinmesini ve bunun aktarılan kişilere bildirilmesini istemek.',
        'Yalnızca otomatik sistemlerle yapılan inceleme sonucunda aleyhinize çıkan bir sonuca itiraz etmek.',
        'Kanuna aykırı işleme yüzünden zarar gördüyseniz zararınızın giderilmesini istemek.',
      ],
    ],
  },
  {
    title: 'Haklarınızı nasıl kullanırsınız?',
    body: [
      'Bilgilerinizi Profil bölümünden düzeltebilir, hesabınızı ve bütün verilerinizi Hesap ayarları bölümünden kendiniz silebilirsiniz.',
    ],
  },
];

export default function KvkkScreen() {
  return <PolicyPage title="KVKK aydınlatma metni" sections={SECTIONS} />;
}
