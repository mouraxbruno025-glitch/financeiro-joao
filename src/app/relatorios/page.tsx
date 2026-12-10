
import Link from 'next/link'
import { createClient } from '@/lib/supabase-server'
import { redirect } from 'next/navigation'
import BotaoImprimir from './botao-imprimir'
import ControleFechamento from './controle-fechamento'

function moeda(valor: number) {
  return Number(valor || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })
}

function somar(lista: any[], campo: string) {
  return lista.reduce(
    (total, item) => total + Number(item[campo] || 0),
    0
  )
}

function nomeDoMes(valor: string) {
  return new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${valor}-01T12:00:00Z`))
}

export default async function Relatorios({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>
}) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/')

  const hoje = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())

  const mesAtual = hoje.slice(0, 7)
  const parametros = await searchParams
  const informado = parametros.mes || mesAtual

  const valido =
    /^\d{4}-\d{2}$/.test(informado) &&
    Number(informado.slice(5, 7)) >= 1 &&
    Number(informado.slice(5, 7)) <= 12

  const mesSelecionado = valido ? informado : mesAtual
  const [ano, mes] = mesSelecionado.split('-').map(Number)

  const proximoMes = new Date(
    Date.UTC(ano, mes, 1)
  ).toISOString().slice(0, 10)

  const inicioData = new Date(
    `${mesSelecionado}-01T00:00:00-03:00`
  ).toISOString()

  const proximaData = new Date(
    `${proximoMes}T00:00:00-03:00`
  ).toISOString()

  const [
    recebimentos,
    distribuicoes,
    despesas,
    pagamentos,
    contas,
    fechamentoResultado,
  ] = await Promise.all([
    supabase
      .from('service_receipts')
      .select('received_amount, parts_cost, other_costs, profit')
      .gte('received_at', inicioData)
      .lt('received_at', proximaData),

    supabase
      .from('profit_distributions')
      .select('bills_amount, personal_amount, vault_amount')
      .gte('created_at', inicioData)
      .lt('created_at', proximaData),

    supabase
      .from('expenses')
      .select('amount, expense_type')
      .gte('expense_date', `${mesSelecionado}-01`)
      .lt('expense_date', proximoMes),

    supabase
      .from('fixed_bill_payments')
      .select('amount')
      .gte('paid_at', inicioData)
      .lt('paid_at', proximaData),

    supabase
      .from('fixed_bills')
      .select('expected_amount, due_date')
      .gte('due_date', `${mesSelecionado}-01`)
      .lt('due_date', proximoMes),

    supabase
      .from('monthly_closures')
      .select('closed_at')
      .eq('user_id', user.id)
      .eq('reference_month', `${mesSelecionado}-01`)
      .maybeSingle(),
  ])

  const erro =
    recebimentos.error ||
    distribuicoes.error ||
    despesas.error ||
    pagamentos.error ||
    contas.error ||
    fechamentoResultado.error

  const fechamento = fechamentoResultado.data

  const listaRecebimentos = recebimentos.data || []
  const listaDistribuicoes = distribuicoes.data || []
  const listaDespesas = despesas.data || []
  const listaPagamentos = pagamentos.data || []
  const listaContas = contas.data || []

  const faturamento = somar(
    listaRecebimentos,
    'received_amount'
  )

  const pecas = somar(listaRecebimentos, 'parts_cost')
  const outrosCustos = somar(listaRecebimentos, 'other_costs')
  const custos = pecas + outrosCustos
  const lucro = somar(listaRecebimentos, 'profit')

  const destinadoContas = somar(
    listaDistribuicoes,
    'bills_amount'
  )

  const destinadoPessoal = somar(
    listaDistribuicoes,
    'personal_amount'
  )

  const destinadoCofre = somar(
    listaDistribuicoes,
    'vault_amount'
  )

  const totalDistribuido =
    destinadoContas + destinadoPessoal + destinadoCofre

  const despesasPessoais = listaDespesas
    .filter((item) => item.expense_type === 'personal')
    .reduce((total, item) => total + Number(item.amount || 0), 0)

  const retiradasCofre = listaDespesas
    .filter((item) => item.expense_type === 'vault_withdrawal')
    .reduce((total, item) => total + Number(item.amount || 0), 0)

  const totalPagoContas = somar(listaPagamentos, 'amount')
  const totalPrevistoContas = somar(listaContas, 'expected_amount')

  const saldoPessoal = destinadoPessoal - despesasPessoais
  const saldoCofre = destinadoCofre - retiradasCofre

  const mesesDisponiveis = Array.from(
    { length: 181 },
    (_, indice) => {
      const data = new Date(
        Date.UTC(ano, mes - 1 + 60 - indice, 1)
      )

      const valor = data.toISOString().slice(0, 7)

      return {
        valor,
        nome: nomeDoMes(valor),
      }
    }
  )

  const indicadores = [
    {
      titulo: 'Faturamento recebido',
      valor: faturamento,
      detalhe: 'Total recebido em serviços',
      cor: 'text-blue-700',
      fundo: 'bg-blue-50',
      icone: '💰',
    },
    {
      titulo: 'Custos dos serviços',
      valor: custos,
      detalhe: 'Peças e outros custos',
      cor: 'text-red-700',
      fundo: 'bg-red-50',
      icone: '🧾',
    },
    {
      titulo: 'Lucro do mês',
      valor: lucro,
      detalhe: 'Resultado após os custos',
      cor: 'text-emerald-700',
      fundo: 'bg-emerald-50',
      icone: '📈',
    },
    {
      titulo: 'Lucro distribuído',
      valor: totalDistribuido,
      detalhe: 'Valores separados nas reservas',
      cor: 'text-purple-700',
      fundo: 'bg-purple-50',
      icone: '💵',
    },
  ]

  return (
    <main className="min-h-screen bg-slate-100 p-5 md:p-8 print:min-h-0 print:bg-white print:p-0">
      <div className="mx-auto max-w-7xl print:max-w-none">

        <header className="mb-8 print:mb-5">
          <Link
            href="/dashboard"
            className="text-sm font-semibold text-emerald-700 hover:underline print:hidden"
          >
            ← Voltar ao painel
          </Link>

          <p className="mt-5 text-sm font-semibold text-emerald-600 print:mt-0">
            FINANCEIRO - JOÃO
          </p>

          <h1 className="mt-2 text-3xl font-bold text-slate-900">
            Relatórios financeiros
          </h1>

          <p className="mt-2 text-slate-500">
            Confira o resultado e a movimentação financeira de cada mês.
          </p>
        </header>

        <section className="mb-8 rounded-2xl bg-white p-6 shadow-sm print:hidden">
          <h2 className="text-lg font-bold text-slate-800">
            Selecionar período
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            Escolha o mês que deseja analisar.
          </p>

          <form method="GET" action="/relatorios" className="mt-4">
            <select
              name="mes"
              defaultValue={mesSelecionado}
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-slate-700 sm:max-w-sm"
            >
              {mesesDisponiveis.map((item) => (
                <option key={item.valor} value={item.valor}>
                  {item.nome}
                </option>
              ))}
            </select>

            <button
              type="submit"
              className="mt-3 block w-full rounded-xl bg-emerald-600 px-5 py-3 font-semibold text-white hover:bg-emerald-700 sm:w-auto"
            >
              Consultar relatório
            </button>
          </form>
        </section>

        {erro && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 print:hidden">
            Não foi possível carregar todos os dados. Confira a conexão com o Supabase.
          </div>
        )}

        <ControleFechamento
          mes={mesSelecionado}
          fechado={Boolean(fechamento)}
          dataFechamento={fechamento?.closed_at || null}
        />

        <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end print:mb-5">
          <div>
            <h2 className="text-xl font-bold capitalize text-slate-800">
              Resultado de {nomeDoMes(mesSelecionado)}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Resumo de todos os lançamentos registrados no período.
            </p>
          </div>

          <BotaoImprimir />
        </div>

        <section className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-2">
          {indicadores.map((item) => (
            <div key={item.titulo} className="rounded-2xl bg-white p-6 shadow-sm print:break-inside-avoid print:border print:border-slate-200 print:shadow-none">
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-slate-500">
                  {item.titulo}
                </p>
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${item.fundo} text-xl`}>
                  {item.icone}
                </div>
              </div>

              <p className={`mt-4 text-2xl font-bold ${item.cor}`}>
                {moeda(item.valor)}
              </p>

              <p className="mt-2 text-xs text-slate-400">
                {item.detalhe}
              </p>
            </div>
          ))}
        </section>

        <section className="mt-8 grid gap-5 lg:grid-cols-2 print:grid-cols-2 print:gap-4">

          <div className="rounded-2xl bg-white p-6 shadow-sm print:break-inside-avoid print:border print:border-slate-200 print:shadow-none">
            <h2 className="mb-5 text-lg font-bold text-slate-800">
              Composição do faturamento
            </h2>

            <div className="space-y-4">
              <div className="flex justify-between">
                <span className="text-slate-600">Faturamento</span>
                <strong>{moeda(faturamento)}</strong>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-600">Peças</span>
                <strong className="text-red-600">{moeda(pecas)}</strong>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-600">Outros custos</span>
                <strong className="text-red-600">{moeda(outrosCustos)}</strong>
              </div>

              <div className="flex justify-between border-t border-slate-100 pt-4">
                <span className="font-bold text-slate-800">Lucro</span>
                <strong className="text-lg text-emerald-700">
                  {moeda(lucro)}
                </strong>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-sm print:break-inside-avoid print:border print:border-slate-200 print:shadow-none">
            <h2 className="mb-5 text-lg font-bold text-slate-800">
              Distribuição do lucro
            </h2>

            <div className="space-y-5">
              <div>
                <div className="mb-2 flex justify-between">
                  <span className="text-slate-600">🏠 Contas fixas</span>
                  <strong className="text-emerald-700">{moeda(destinadoContas)}</strong>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-emerald-500"
                    style={{ width: `${lucro > 0 ? Math.min(100, destinadoContas / lucro * 100) : 0}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-2 flex justify-between">
                  <span className="text-slate-600">👤 Pessoal</span>
                  <strong className="text-purple-700">{moeda(destinadoPessoal)}</strong>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-purple-500"
                    style={{ width: `${lucro > 0 ? Math.min(100, destinadoPessoal / lucro * 100) : 0}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-2 flex justify-between">
                  <span className="text-slate-600">🔒 Cofre</span>
                  <strong className="text-amber-700">{moeda(destinadoCofre)}</strong>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-amber-400"
                    style={{ width: `${lucro > 0 ? Math.min(100, destinadoCofre / lucro * 100) : 0}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-sm print:break-inside-avoid print:border print:border-slate-200 print:shadow-none">
            <h2 className="mb-5 text-lg font-bold text-slate-800">
              Contas fixas
            </h2>

            <div className="space-y-4">
              <div className="flex justify-between">
                <span className="text-slate-600">Total previsto</span>
                <strong>{moeda(totalPrevistoContas)}</strong>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-600">Pagamentos realizados no mês</span>
                <strong className="text-emerald-700">{moeda(totalPagoContas)}</strong>
              </div>

              <p className="border-t border-slate-100 pt-3 text-xs text-slate-400">
                O total previsto considera contas com vencimento neste mês. Os pagamentos são somados pela data em que foram registrados.
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-sm print:break-inside-avoid print:border print:border-slate-200 print:shadow-none">
            <h2 className="mb-5 text-lg font-bold text-slate-800">
              Despesas e retiradas
            </h2>

            <div className="space-y-4">
              <div className="flex justify-between">
                <span className="text-slate-600">Despesas pessoais</span>
                <strong className="text-red-600">{moeda(despesasPessoais)}</strong>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-600">Retiradas do cofre</span>
                <strong className="text-red-600">{moeda(retiradasCofre)}</strong>
              </div>

              <div className="flex justify-between border-t border-slate-100 pt-4">
                <span className="text-slate-600">Saldo da reserva pessoal no mês</span>
                <strong className={saldoPessoal < 0 ? 'text-red-600' : 'text-purple-700'}>
                  {moeda(saldoPessoal)}
                </strong>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-600">Saldo do cofre no mês</span>
                <strong className={saldoCofre < 0 ? 'text-red-600' : 'text-amber-700'}>
                  {moeda(saldoCofre)}
                </strong>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-8 rounded-2xl bg-white p-6 shadow-sm print:break-inside-avoid print:border print:border-slate-200 print:shadow-none">
          <h2 className="text-lg font-bold text-slate-800">
            Fechamento do mês
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            Foram recebidos {moeda(faturamento)} em serviços. Após {moeda(custos)} em custos, o lucro registrado foi de {moeda(lucro)}.
          </p>

          <p className="mt-2 text-sm text-slate-500">
            Desse lucro, {moeda(totalDistribuido)} foram distribuídos entre as reservas.
          </p>
        </section>

        <footer className="mt-8 pb-4 text-center text-sm text-slate-400 print:mt-5">
          Financeiro - João
        </footer>
      </div>
    </main>
  )
}
