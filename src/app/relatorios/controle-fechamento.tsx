
'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase'

type Props = {
  mes: string
  fechado: boolean
  dataFechamento: string | null
}

export default function ControleFechamento({
  mes,
  fechado: fechadoInicial,
  dataFechamento: dataInicial,
}: Props) {
  const [fechado, setFechado] = useState(fechadoInicial)
  const [dataFechamento, setDataFechamento] = useState(dataInicial)
  const [carregando, setCarregando] = useState(false)
  const [erro, setErro] = useState('')

  async function alterarFechamento() {
    const acao = fechado ? 'reabrir' : 'fechar'

    const confirmado = window.confirm(
      fechado
        ? `Deseja reabrir o mês ${mes}?`
        : `Confirma o fechamento do mês ${mes}? Confira os valores antes de continuar.`
    )

    if (!confirmado) return

    setCarregando(true)
    setErro('')

    const supabase = createClient()

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      setErro('Sua sessão expirou. Entre novamente.')
      setCarregando(false)
      return
    }

    if (fechado) {
      const { error } = await supabase
        .from('monthly_closures')
        .delete()
        .eq('user_id', user.id)
        .eq('reference_month', `${mes}-01`)

      if (error) {
        setErro('Não foi possível reabrir o mês.')
      } else {
        setFechado(false)
        setDataFechamento(null)
      }
    } else {
      const { data, error } = await supabase
        .from('monthly_closures')
        .insert({
          user_id: user.id,
          reference_month: `${mes}-01`,
        })
        .select('closed_at')
        .single()

      if (error) {
        setErro('Não foi possível fechar o mês.')
      } else {
        setFechado(true)
        setDataFechamento(data.closed_at)
      }
    }

    setCarregando(false)
  }

  return (
    <section className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm print:hidden">
      {fechado ? (
        <>
          <p className="font-bold text-emerald-700">
            ✓ Mês fechado
          </p>

          <p className="mt-2 text-sm text-slate-500">
            Fechado em:{' '}
            {dataFechamento
              ? new Date(dataFechamento).toLocaleString('pt-BR')
              : 'Data não disponível'}
          </p>
        </>
      ) : (
        <>
          <p className="font-bold text-slate-800">
            Mês ainda aberto
          </p>

          <p className="mt-1 text-sm text-slate-500">
            Confira o relatório antes de realizar o fechamento.
          </p>
        </>
      )}

      <button
        onClick={alterarFechamento}
        disabled={carregando}
        className={`mt-4 rounded-xl px-5 py-3 font-semibold text-white disabled:opacity-50 ${
          fechado
            ? 'bg-amber-600 hover:bg-amber-700'
            : 'bg-emerald-600 hover:bg-emerald-700'
        }`}
      >
        {carregando
          ? 'Aguarde...'
          : fechado
            ? 'Reabrir mês'
            : 'Fechar mês'}
      </button>

      {erro && (
        <p className="mt-3 text-sm text-red-600">
          {erro}
        </p>
      )}
    </section>
  )
}
