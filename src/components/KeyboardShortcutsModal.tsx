import React from 'react';
import { X, Command, Music, Navigation, Clock, Volume2, SlidersHorizontal } from 'lucide-react';

interface KeyboardShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ShortcutItem {
  keys: string[];
  desc: string;
}

interface ShortcutCategory {
  title: string;
  icon: React.ReactNode;
  items: ShortcutItem[];
}

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  isOpen,
  onClose,
}) => {
  if (!isOpen) return null;

  const categories: ShortcutCategory[] = [
    {
      title: 'Pemasukan Not Angka',
      icon: <Music className="w-3.5 h-3.5 text-[#57534E] dark:text-[#A1A1AA]" />,
      items: [
        { keys: ['1', '–', '7'], desc: 'Masukkan nada solmisasi (1 do s/d 7 si)' },
        { keys: ['0'], desc: 'Tanda istirahat / diam' },
        { keys: ['.'], desc: 'Titik perpanjangan nada (tahan ketukan)' },
        { keys: ['Backspace', 'Del'], desc: 'Hapus not yang sedang dipilih' },
      ],
    },
    {
      title: 'Navigasi & Seleksi Rentang',
      icon: <Navigation className="w-3.5 h-3.5 text-[#57534E] dark:text-[#A1A1AA]" />,
      items: [
        { keys: ['←', '→'], desc: 'Pilih not sebelumnya atau berikutnya' },
        { keys: ['Shift', 'Klik'], desc: 'Pilih rentang banyak not sekaligus' },
        { keys: ['Klik', 'No.'], desc: 'Klik nomor birama untuk memilih seluruh birama' },
        { keys: ['Tab'], desc: 'Loncat ke birama berikutnya' },
        { keys: ['Shift', 'Tab'], desc: 'Loncat ke birama sebelumnya' },
        { keys: ['Esc'], desc: 'Lepaskan seleksi not atau tutup dialog' },
      ],
    },
    {
      title: 'Oktaf & Tanda Kromatis',
      icon: <SlidersHorizontal className="w-3.5 h-3.5 text-[#57534E] dark:text-[#A1A1AA]" />,
      items: [
        { keys: ['↑'], desc: 'Naikkan oktaf nada terpilih (tambah titik atas 1̇)' },
        { keys: ['↓'], desc: 'Turunkan oktaf nada terpilih (tambah titik bawah 1̣)' },
        { keys: ['Alt', '↑'], desc: 'Kromatis coret naik / Kres (1̸ di, 2̸ ri, 4̸ fi, 5̸ sel)' },
        { keys: ['Alt', '↓'], desc: 'Kromatis coret turun / Mol (7\\ sa, 3\\ ma)' },
        { keys: ['Alt', '0'], desc: 'Kembalikan nada ke asal (Natural)' },
      ],
    },
    {
      title: 'Nilai Ketukan / Durasi',
      icon: <Clock className="w-3.5 h-3.5 text-[#57534E] dark:text-[#A1A1AA]" />,
      items: [
        { keys: ['q'], desc: 'Setel nilai 1 ketuk (not 1/4)' },
        { keys: ['e'], desc: 'Setel nilai 1/2 ketuk (not 1/8 garis satu)' },
        { keys: ['s'], desc: 'Setel nilai 1/4 ketuk (not 1/16 garis dua)' },
        { keys: ['h'], desc: 'Setel nilai 2 ketuk (not 1/2)' },
        { keys: ['w'], desc: 'Setel nilai 4 ketuk (not penuh 1/1)' },
        { keys: ['[', ']'], desc: 'Perpendek / Perpanjang durasi ketukan' },
      ],
    },
    {
      title: 'Papan Klip & Pemutaran Audio',
      icon: <Volume2 className="w-3.5 h-3.5 text-[#57534E] dark:text-[#A1A1AA]" />,
      items: [
        { keys: ['Ctrl', 'C'], desc: 'Salin not atau birama terpilih (Copy)' },
        { keys: ['Ctrl', 'V'], desc: 'Tempelkan not atau birama (Paste)' },
        { keys: ['Spasi'], desc: 'Putar / Jeda audio sintesis partitur' },
        { keys: ['Ctrl', 'Z'], desc: 'Urungkan perubahan terakhir (Undo)' },
        { keys: ['Ctrl', 'Y'], desc: 'Ulangi perubahan (Redo)' },
      ],
    },
    {
      title: 'Panel, Jalur & Lipat Tampilan',
      icon: <Command className="w-3.5 h-3.5 text-[#57534E] dark:text-[#A1A1AA]" />,
      items: [
        { keys: ['v'], desc: 'Ganti jalur vokal (Sopran ➜ Alto ➜ Tenor ➜ Bas)' },
        { keys: ['k'], desc: 'Buka / Tutup panel akor harmoni' },
        { keys: ['l'], desc: 'Buka mesin pemenggal suku kata lirik' },
        { keys: ['m'], desc: 'Tambah 1 birama baru ke semua jalur' },
        { keys: ['b'], desc: 'Lipat / Buka bilah samping jalur SATB' },
        { keys: ['f'], desc: 'Lipat / Buka semua panel atas (mode layar lega)' },
        { keys: ['t'], desc: 'Buka dialog transposisi nada' },
        { keys: ['a'], desc: 'Buka kustomisasi estetika visual & tipografi' },
        { keys: ['?'], desc: 'Buka panduan pintasan papan ketik ini' },
      ],
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 dark:bg-black/65 backdrop-blur-[2px] p-4 select-none">
      <div className="bg-white dark:bg-[#1C1C21] border border-[#D6D3CB] dark:border-[#2E2E36] rounded-lg shadow-2xl max-w-3xl w-full flex flex-col overflow-hidden text-xs text-[#18181B] dark:text-[#F4F4F5]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E7E4DC] dark:border-[#2C2C32] bg-[#FAF9F6] dark:bg-[#16161A]">
          <div>
            <h2 className="font-serif text-base font-semibold text-[#18181B] dark:text-[#F4F4F5] tracking-tight">
              Panduan Pintasan Papan Ketik (Keyboard Shortcuts)
            </h2>
            <p className="text-xs text-[#78716C] dark:text-[#9CA3AF] mt-0.5">
              Penyuntingan not angka super cepat menggunakan papan ketik standar
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panduan pintasan"
            className="p-1.5 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body Grid */}
        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6 max-h-[72vh] overflow-y-auto">
          {categories.map((cat, cIdx) => (
            <div key={`cat_${cIdx}`} className="space-y-2.5">
              <div className="flex items-center gap-2 font-semibold text-[#18181B] dark:text-[#F4F4F5] pb-1.5 border-b border-[#E7E4DC] dark:border-[#2C2C32]">
                {cat.icon}
                <span>{cat.title}</span>
              </div>

              <div className="space-y-2">
                {cat.items.map((item, iIdx) => (
                  <div
                    key={`item_${cIdx}_${iIdx}`}
                    className="flex items-center justify-between gap-3 text-[11px]"
                  >
                    <span className="text-[#57534E] dark:text-[#A1A1AA] text-left">{item.desc}</span>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      {item.keys.map((k, kIdx) => (
                        <kbd
                          key={`kbd_${kIdx}`}
                          className="px-1.5 py-0.5 rounded bg-[#F5F3EE] dark:bg-[#141418] border border-[#D6D3C9] dark:border-[#34343C] font-mono text-[#18181B] dark:text-[#F4F4F5] text-[10px] font-medium shadow-[0_1px_0_#D6D3C9] dark:shadow-[0_1px_0_#2C2C32]"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-3 border-t border-[#E7E4DC] dark:border-[#2C2C32] bg-[#FAF9F6] dark:bg-[#16161A] text-[11px] text-[#57534E] dark:text-[#A1A1AA]">
          <span>
            Tips: Tekan tombol{' '}
            <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-[#141418] border border-[#D6D3C9] dark:border-[#34343C] text-[#18181B] dark:text-[#F4F4F5] font-mono text-[10px] shadow-[0_1px_0_#D6D3C9] dark:shadow-[0_1px_0_#2C2C32]">
              ?
            </kbd>{' '}
            kapan saja untuk membuka panduan ini.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#2E2D2B] dark:hover:bg-[#E4E4E7] text-[#FAF9F6] dark:text-[#18181B] text-xs font-medium transition-colors cursor-pointer"
          >
            Mengerti, Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
