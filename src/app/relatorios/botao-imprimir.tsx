
'use client'

export default function BotaoImprimir() {
  return (
    <button
      onClick={() => window.print()}
      className="rounded-xl bg-emerald-600 px-5 py-3 font-semibold text-white shadow-sm hover:bg-emerald-700 print:hidden"
    >
      🖨️ Imprimir / Salvar PDF
    </button>
  )
}
