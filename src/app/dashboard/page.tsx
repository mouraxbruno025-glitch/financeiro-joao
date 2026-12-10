
import Link from 'next/link'
import { createClient } from '@/lib/supabase-server'
import { redirect } from 'next/navigation'

function moeda(valor: number) {
  return valor.toLocaleString('pt-BR', {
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

function chaveMes(data: string) {
  const dataObj = new Date(data)

  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
  }).format(dataObj)
}

function nomeDoMes(valor: string, curto = false) {
  return new Intl.DateTimeFormat('pt-BR', {
    month: curto ? 'short' : 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${valor}-01T12:00:00Z`))
}

function variacao(atual: number, anterior: number) {
  const diferenca = atual - anterior

  if (anterior === 0) {
    return atual === 0
      ? 'Sem alteração'
      : 'Sem dados no mês anterior'
  }

  const percentual = (diferenca / Math.abs(anterior)) * 100
  const sinal = percentual > 0 ? '+' : ''

  return `${sinal}${percentual.toFixed(1).replace('.', ',')}%`
}

type DadosFinanceiros = {
  faturamento: number
  custos: number
  lucro: number
  cofre: number
}

export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>
}) {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/')
  }

  const hoje = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())

  const mesAtual = hoje.slice(0, 7)

  const parametros = await searchParams
  const mesInformado = parametros.mes || mesAtual

  const mesValido =
    /^\d{4}-\d{2}$/.test(mesInformado) &&
    Number(mesInformado.slice(5, 7)) >= 1 &&
    Number(mesInformado.slice(5, 7)) <= 12

  const mesSelecionado = mesValido ? mesInformado : mesAtual

  const [ano, mes] = mesSelecionado.split('-').map(Number)

  const inicioMes = `${mesSelecionado}-01`

  const proximoMes = new Date(
    Date.UTC(ano, mes, 1)
  ).toISOString().slice(0, 10)

  const inicioData = new Date(
    `${inicioMes}T00:00:00-03:00`
  ).toISOString()

  const proximaData = new Date(
    `${proximoMes}T00:00:00-03:00`
  ).toISOString()

  const inicioHistorico = new Date(
    Date.UTC(ano, mes - 6, 1)
  ).toISOString().slice(0, 10)

  const inicioHistoricoData = new Date(
    `${inicioHistorico}T00:00:00-03:00`
  ).toISOString()

  const [
    recebimentos,
    distribuicoes,
    contas,
    despesas,
  ] = await Promise.all([
    supabase
      .from('service_receipts')
      .select('received_amount, parts_cost, other_costs, profit, received_at')
      .gte('received_at', inicioHistoricoData)
      .lt('received_at', proximaData),

    supabase
      .from('profit_distributions')
      .select('bills_amount, personal_amount, vault_amount, created_at'),

    supabase
      .from('fixed_bills')
      .select('expected_amount, paid_amount, due_date')
      .gte('due_date', inicioMes)
      .lt('due_date', proximoMes),

    supabase
      .from('expenses')
      .select('amount, expense_type, expense_date'),
  ])

  const erroBanco =
    recebimentos.error ||
    distribuicoes.error ||
    contas.error ||
    despesas.error

  const listaRecebimentos = recebimentos.data || []
  const listaDistribuicoes = distribuicoes.data || []
  const listaContas = contas.data || []
  const listaDespesas = despesas.data || []

  // SALDO ACUMULADO DO COFRE
  const totalCofreAcumulado = somar(
    listaDistribuicoes,
    'vault_amount'
  )

  const totalRetiradasCofreAcumuladas = listaDespesas
    .filter((item) => item.expense_type === 'vault_withdrawal')
    .reduce(
      (total, item) => total + Number(item.amount || 0),
      0
    )

  const saldoCofreAcumulado =
    totalCofreAcumulado - totalRetiradasCofreAcumuladas

  // SEIS MESES DE HISTÓRICO
  const mesesHistorico = Array.from(
    { length: 6 },
    (_, indice) => {
      const data = new Date(
        Date.UTC(ano, mes - 6 + indice, 1)
      )

      return data.toISOString().slice(0, 7)
    }
  )

  const evolucao = mesesHistorico.map((chave) => {
    const recebimentosMes = listaRecebimentos.filter(
      (item) => chaveMes(item.received_at) === chave
    )

    const distribuicoesMes = listaDistribuicoes.filter(
      (item) => chaveMes(item.created_at) === chave
    )

    const faturamento = somar(
      recebimentosMes,
      'received_amount'
    )

    const custos =
      somar(recebimentosMes, 'parts_cost') +
      somar(recebimentosMes, 'other_costs')

    const lucro = somar(recebimentosMes, 'profit')

    const cofre = somar(
      distribuicoesMes,
      'vault_amount'
    )

    return {
      chave,
      mes: nomeDoMes(chave, true),
      faturamento,
      custos,
      lucro,
      cofre,
    }
  })

  const dadosSelecionados: DadosFinanceiros =
    evolucao.find(
      (item) => item.chave === mesSelecionado
    ) || {
      faturamento: 0,
      custos: 0,
      lucro: 0,
      cofre: 0,
    }

  // COMPARAÇÃO COM O MÊS ANTERIOR
  const mesAnterior = new Date(
    Date.UTC(ano, mes - 2, 1)
  ).toISOString().slice(0, 7)

  let dadosAnteriores: DadosFinanceiros | undefined =
    evolucao.find(
      (item) => item.chave === mesAnterior
    )

  if (!dadosAnteriores) {
    const inicioMesAnterior = `${mesAnterior}-01`

    const [anoAnterior, numeroMesAnterior] = mesAnterior
      .split('-')
      .map(Number)

    const proximoMesAnterior = new Date(
      Date.UTC(anoAnterior, numeroMesAnterior, 1)
    ).toISOString().slice(0, 10)

    const inicioAnteriorData = new Date(
      `${inicioMesAnterior}T00:00:00-03:00`
    ).toISOString()

    const proximoAnteriorData = new Date(
      `${proximoMesAnterior}T00:00:00-03:00`
    ).toISOString()

    const [recebimentosAnteriores, distribuicoesAnteriores] =
      await Promise.all([
        supabase
          .from('service_receipts')
          .select('received_amount, parts_cost, other_costs, profit')
          .gte('received_at', inicioAnteriorData)
          .lt('received_at', proximoAnteriorData),

        supabase
          .from('profit_distributions')
          .select('vault_amount')
          .gte('created_at', inicioAnteriorData)
          .lt('created_at', proximoAnteriorData),
      ])

    const listaAnterior = recebimentosAnteriores.data || []

    dadosAnteriores = {
      faturamento: somar(listaAnterior, 'received_amount'),
      custos:
        somar(listaAnterior, 'parts_cost') +
        somar(listaAnterior, 'other_costs'),
      lucro: somar(listaAnterior, 'profit'),
      cofre: somar(
        distribuicoesAnteriores.data || [],
        'vault_amount'
      ),
    }
  }

  // DADOS DO MÊS SELECIONADO
  const recebimentosDoMes = listaRecebimentos.filter(
    (item) => chaveMes(item.received_at) === mesSelecionado
  )

  const distribuicoesMes = listaDistribuicoes.filter(
    (item) => chaveMes(item.created_at) === mesSelecionado
  )

  const despesasDoMes = listaDespesas.filter(
    (item) => item.expense_date?.slice(0, 7) === mesSelecionado
  )

  const faturamentoMes = dadosSelecionados.faturamento

  const custosPecas = somar(
    recebimentosDoMes,
    'parts_cost'
  )

  const outrosCustos = somar(
    recebimentosDoMes,
    'other_costs'
  )

  const custosTotais = custosPecas + outrosCustos
  const lucroMes = dadosSelecionados.lucro

  const totalContas = somar(
    distribuicoesMes,
    'bills_amount'
  )

  const totalPessoal = somar(
    distribuicoesMes,
    'personal_amount'
  )

  const totalCofre = somar(
    distribuicoesMes,
    'vault_amount'
  )

  // CONTAS FIXAS
  const totalContasPrevistas = somar(
    listaContas,
    'expected_amount'
  )

  const totalContasPagas = somar(
    listaContas,
    'paid_amount'
  )

  const totalContasPendentes = listaContas.reduce(
    (total, item) =>
      total + Math.max(
        0,
        Number(item.expected_amount || 0) -
        Number(item.paid_amount || 0)
      ),
    0
  )

  // DESPESAS PESSOAIS
  const despesasPessoais = despesasDoMes
    .filter((item) => item.expense_type === 'personal')
    .reduce(
      (total, item) => total + Number(item.amount || 0),
      0
    )

  // RETIRADAS DO COFRE NO MÊS
  const retiradasCofre = despesasDoMes
    .filter((item) => item.expense_type === 'vault_withdrawal')
    .reduce(
      (total, item) => total + Number(item.amount || 0),
      0
    )

  const saldoContasMes = totalContas - totalContasPagas
  const saldoPessoalMes = totalPessoal - despesasPessoais
  const saldoCofreMes = totalCofre - retiradasCofre

  const nomeMes = nomeDoMes(mesSelecionado)

  // MESES DISPONÍVEIS: 10 ANOS ANTERIORES E 5 ANOS FUTUROS
  const [anoReferencia, mesReferencia] = mesAtual.split('-').map(Number)

  const mesesDisponiveis = Array.from(
    { length: 181 },
    (_, indice) => {
      const data = new Date(
        Date.UTC(
          anoReferencia,
          mesReferencia - 1 + 60 - indice,
          1
        )
      )

      const valor = data.toISOString().slice(0, 7)

      return {
        valor,
        nome: nomeDoMes(valor),
      }
    }
  )

  // MENU PRINCIPAL
  const menu = [
    {
      titulo: 'Visão geral',
      descricao: 'Painel financeiro',
      href: '/dashboard',
      icone: '📊',
    },
    {
      titulo: 'Cadastrar serviço',
      descricao: 'Registrar novo serviço',
      href: '/servicos',
      icone: '🛠️',
    },
    {
      titulo: 'Histórico de serviços',
      descricao: 'Consultar serviços cadastrados',
      href: '/historico',
      icone: '📋',
    },
    {
      titulo: 'Contas fixas',
      descricao: 'Cadastrar e controlar pagamentos',
      href: '/contas',
      icone: '🏠',
    },
    {
      titulo: 'Despesas',
      descricao: 'Registrar gastos pessoais e retiradas',
      href: '/despesas',
      icone: '💸',
    },
    {
      titulo: 'Cofre',
      descricao: 'Saldo acumulado e movimentações',
      href: '/cofre',
      icone: '🔒',
    },
    {
      titulo: 'Configurações financeiras',
      descricao: 'Alterar a divisão dos lucros',
      href: '/configuracoes',
      icone: '⚙️',
    },
    {
      titulo: 'Relatórios',
      descricao: 'Fechamento e análise mensal',
      href: '/relatorios',
      icone: '📑',
    },
  ]

  const cards = [
    {
      titulo: 'Faturamento recebido',
      valor: faturamentoMes,
      descricao: 'Recebimentos dos serviços',
      cor: 'text-blue-700',
      fundo: 'bg-blue-50',
      icone: '💰',
    },
    {
      titulo: 'Custos dos serviços',
      valor: custosTotais,
      descricao: 'Peças e outros custos',
      cor: 'text-red-700',
      fundo: 'bg-red-50',
      icone: '🧾',
    },
    {
      titulo: 'Lucro do mês',
      valor: lucroMes,
      descricao: 'Faturamento menos custos',
      cor: 'text-emerald-700',
      fundo: 'bg-emerald-50',
      icone: '📈',
    },
    {
      titulo: 'Lucro distribuído',
      valor: totalContas + totalPessoal + totalCofre,
      descricao: 'Divisão entre as três reservas',
      cor: 'text-purple-700',
      fundo: 'bg-purple-50',
      icone: '💵',
    },
  ]

  const maiorValorGrafico = Math.max(
    1,
    ...evolucao.flatMap((item) => [
      item.faturamento,
      item.custos,
      item.lucro,
    ])
  )

  const maiorCofreGrafico = Math.max(
    1,
    ...evolucao.map((item) => item.cofre)
  )

  return (
    <main className="min-h-screen bg-slate-100 p-5 md:p-8">
      <div className="mx-auto max-w-7xl">

        <header className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold text-emerald-600">
              FINANCEIRO - JOÃO
            </p>

            <h1 className="mt-2 text-3xl font-bold text-slate-900">
              Visão geral
            </h1>

            <p className="mt-2 text-slate-500">
              Bem-vindo ao seu controle financeiro!
            </p>
          </div>

          <div className="rounded-xl bg-white px-4 py-3 shadow-sm">
            <p className="text-xs text-slate-500">
              Conta conectada
            </p>

            <p className="text-sm font-semibold text-slate-800">
              {user.email}
            </p>
          </div>
        </header>

        {/* MENU PRINCIPAL */}
        <section className="mb-8">
          <h2 className="mb-4 text-lg font-bold text-slate-800">
            Menu principal
          </h2>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {menu.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="group rounded-2xl bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
              >
                <div className="flex items-center gap-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-2xl">
                    {item.icone}
                  </div>

                  <div>
                    <h3 className="font-bold text-slate-800 group-hover:text-emerald-700">
                      {item.titulo}
                    </h3>

                    <p className="mt-1 text-sm text-slate-500">
                      {item.descricao}
                    </p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* SELEÇÃO DE MÊS */}
        <section className="mb-8 rounded-2xl bg-white p-6 shadow-sm">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="text-lg font-bold text-slate-800">
                Analisar outro mês
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Escolha o período que deseja consultar.
              </p>
            </div>

            <form method="GET" action="/dashboard">
              <select
                name="mes"
                defaultValue={mesSelecionado}
                className="w-full min-w-64 rounded-xl border border-slate-300 bg-white px-4 py-3 font-medium text-slate-700 outline-none focus:border-emerald-500"
              >
                {mesesDisponiveis.map((item) => (
                  <option key={item.valor} value={item.valor}>
                    {item.nome}
                  </option>
                ))}
              </select>

              <button
                type="submit"
                className="mt-3 w-full rounded-xl bg-emerald-600 px-5 py-3 font-semibold text-white transition hover:bg-emerald-700"
              >
                Consultar mês
              </button>
            </form>
          </div>

          {mesSelecionado !== mesAtual && (
            <div className="mt-4">
              <Link
                href="/dashboard"
                className="text-sm font-semibold text-emerald-700 hover:underline"
              >
                ← Voltar para o mês atual
              </Link>
            </div>
          )}
        </section>

        {/* RESUMO FINANCEIRO */}
        <section>
          <div className="mb-4">
            <h2 className="text-lg font-bold capitalize text-slate-800">
              Resumo financeiro — {nomeMes}
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              Valores dos lançamentos do período selecionado.
            </p>
          </div>

          {erroBanco && (
            <div className="mb-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
              Não foi possível carregar todos os dados financeiros.
              Confira a conexão com o Supabase.
            </div>
          )}

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {cards.map((item) => (
              <div
                key={item.titulo}
                className="rounded-2xl bg-white p-6 shadow-sm"
              >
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
                  {item.descricao}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* COMPARAÇÃO COM O MÊS ANTERIOR */}
        <section className="mt-8 rounded-2xl bg-white p-6 shadow-sm md:p-8">
          <h2 className="text-xl font-bold text-slate-800">
            Comparativo mensal
          </h2>

          <p className="mt-1 text-sm text-slate-500">
            {nomeDoMes(mesSelecionado)} comparado com {nomeDoMes(mesAnterior)}.
          </p>

          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                titulo: 'Faturamento',
                atual: dadosSelecionados.faturamento,
                anterior: dadosAnteriores.faturamento,
              },
              {
                titulo: 'Custos',
                atual: dadosSelecionados.custos,
                anterior: dadosAnteriores.custos,
              },
              {
                titulo: 'Lucro',
                atual: dadosSelecionados.lucro,
                anterior: dadosAnteriores.lucro,
              },
              {
                titulo: 'Destino ao cofre',
                atual: dadosSelecionados.cofre,
                anterior: dadosAnteriores.cofre,
              },
            ].map((item) => (
              <div
                key={item.titulo}
                className="rounded-xl border border-slate-100 p-4"
              >
                <p className="text-sm text-slate-500">
                  {item.titulo}
                </p>

                <p className="mt-2 text-xl font-bold text-slate-800">
                  {moeda(item.atual)}
                </p>

                <p className="mt-2 text-xs text-slate-500">
                  Mês anterior: {moeda(item.anterior)}
                </p>

                <p className={`mt-2 text-sm font-semibold ${
                  item.atual >= item.anterior
                    ? 'text-emerald-700'
                    : 'text-red-600'
                }`}>
                  {variacao(item.atual, item.anterior)}
                </p>
              </div>
            ))}
          </div>

          <p className="mt-4 text-xs text-slate-400">
            Aumento de custos não significa melhora no resultado.
            Analise os indicadores em conjunto.
          </p>
        </section>

        {/* EVOLUÇÃO FINANCEIRA */}
        <section className="mt-8 rounded-2xl bg-white p-6 shadow-sm md:p-8">
          <h2 className="text-xl font-bold text-slate-800">
            Evolução financeira
          </h2>

          <p className="mb-6 mt-1 text-sm text-slate-500">
            Faturamento, custos e lucro nos seis meses até o período escolhido.
          </p>

          <div className="space-y-6">
            {evolucao.map((item) => (
              <div key={item.chave}>
                <div className="mb-3 flex items-center justify-between">
                  <p className="font-semibold capitalize text-slate-700">
                    {item.mes}
                  </p>

                  <p className="text-sm font-bold text-slate-800">
                    {moeda(item.faturamento)}
                  </p>
                </div>

                <div className="space-y-2">
                  <div>
                    <div className="mb-1 flex justify-between text-xs text-slate-500">
                      <span>Faturamento</span>
                      <span>{moeda(item.faturamento)}</span>
                    </div>

                    <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-blue-500"
                        style={{
                          width: `${Math.max(0, (item.faturamento / maiorValorGrafico) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-xs text-slate-500">
                      <span>Custos</span>
                      <span>{moeda(item.custos)}</span>
                    </div>

                    <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-red-400"
                        style={{
                          width: `${Math.max(0, (item.custos / maiorValorGrafico) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-xs text-slate-500">
                      <span>Lucro</span>
                      <span>{moeda(item.lucro)}</span>
                    </div>

                    <div className="h-3 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{
                          width: `${Math.max(0, (item.lucro / maiorValorGrafico) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-wrap gap-5 border-t border-slate-100 pt-5 text-xs text-slate-500">
            <span>🔵 Faturamento</span>
            <span>🔴 Custos</span>
            <span>🟢 Lucro</span>
          </div>
        </section>

        {/* EVOLUÇÃO DO COFRE */}
        <section className="mt-8 rounded-2xl bg-white p-6 shadow-sm md:p-8">
          <h2 className="text-xl font-bold text-slate-800">
            Evolução do cofre
          </h2>

          <p className="mb-6 mt-1 text-sm text-slate-500">
            Valores destinados ao cofre em cada mês.
          </p>

          <div className="space-y-5">
            {evolucao.map((item) => (
              <div key={item.chave}>
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-sm font-medium capitalize text-slate-700">
                    {item.mes}
                  </p>

                  <p className="text-sm font-bold text-amber-700">
                    {moeda(item.cofre)}
                  </p>
                </div>

                <div className="h-4 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-amber-400"
                    style={{
                      width: `${Math.max(0, (item.cofre / maiorCofreGrafico) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* SALDO ACUMULADO DO COFRE */}
        <section className="mt-8 rounded-2xl bg-white p-6 shadow-sm md:p-8">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-2xl">
              🔒
            </div>

            <div>
              <h2 className="text-xl font-bold text-slate-800">
                Saldo acumulado do cofre
              </h2>

              <p className="text-sm text-slate-500">
                Total guardado desde o primeiro lançamento.
              </p>
            </div>
          </div>

          <p className={`mt-6 text-3xl font-bold ${
            saldoCofreAcumulado < 0
              ? 'text-red-600'
              : 'text-amber-700'
          }`}>
            {moeda(saldoCofreAcumulado)}
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl bg-emerald-50 p-4">
              <p className="text-sm text-slate-600">
                Total destinado ao cofre
              </p>

              <p className="mt-2 text-lg font-bold text-emerald-700">
                {moeda(totalCofreAcumulado)}
              </p>
            </div>

            <div className="rounded-xl bg-red-50 p-4">
              <p className="text-sm text-slate-600">
                Total retirado do cofre
              </p>

              <p className="mt-2 text-lg font-bold text-red-600">
                {moeda(totalRetiradasCofreAcumuladas)}
              </p>
            </div>
          </div>
        </section>

        {/* DISTRIBUIÇÃO E DESPESAS */}
        <section className="mt-8 grid gap-5 lg:grid-cols-2">

          <div className="rounded-2xl bg-white p-6 shadow-sm">
            <h2 className="mb-5 text-lg font-bold text-slate-800">
              Distribuição do lucro
            </h2>

            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-slate-700">
                    🏠 Contas fixas
                  </p>
                  <p className="text-xs text-slate-400">
                    Valor destinado no mês
                  </p>
                </div>

                <p className="font-bold text-emerald-700">
                  {moeda(totalContas)}
                </p>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-slate-700">
                    👤 Pessoal
                  </p>
                  <p className="text-xs text-slate-400">
                    Valor destinado no mês
                  </p>
                </div>

                <p className="font-bold text-purple-700">
                  {moeda(totalPessoal)}
                </p>
              </div>

              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium text-slate-700">
                    🔒 Cofre
                  </p>
                  <p className="text-xs text-slate-400">
                    Valor guardado no mês
                  </p>
                </div>

                <p className="font-bold text-amber-700">
                  {moeda(totalCofre)}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-sm">
            <h2 className="mb-5 text-lg font-bold text-slate-800">
              Custos e despesas
            </h2>

            <div className="space-y-4">
              <div className="flex justify-between">
                <span className="text-slate-600">Peças</span>
                <strong>{moeda(custosPecas)}</strong>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-600">Outros custos</span>
                <strong>{moeda(outrosCustos)}</strong>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-600">Despesas pessoais</span>
                <strong className="text-red-600">
                  {moeda(despesasPessoais)}
                </strong>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-600">Retiradas do cofre</span>
                <strong className="text-red-600">
                  {moeda(retiradasCofre)}
                </strong>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-sm">
            <h2 className="mb-5 text-lg font-bold text-slate-800">
              Contas fixas do mês
            </h2>

            <div className="space-y-4">
              <div className="flex justify-between">
                <span className="text-slate-600">Total previsto</span>
                <strong>{moeda(totalContasPrevistas)}</strong>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-600">Valor pago registrado</span>
                <strong className="text-emerald-700">
                  {moeda(totalContasPagas)}
                </strong>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-600">Saldo pendente</span>
                <strong className="text-red-600">
                  {moeda(totalContasPendentes)}
                </strong>
              </div>

              <p className="border-t border-slate-100 pt-3 text-xs text-slate-400">
                As contas são agrupadas pelo vencimento. O valor pago é o
                total atualmente registrado em cada conta, não um histórico
                individual de pagamentos por data.
              </p>
            </div>
          </div>

          <div className="rounded-2xl bg-white p-6 shadow-sm">
            <h2 className="mb-5 text-lg font-bold text-slate-800">
              Resultado das reservas no mês
            </h2>

            <div className="space-y-4">
              <div className="flex justify-between">
                <span className="text-slate-600">Contas fixas</span>

                <strong className={
                  saldoContasMes < 0
                    ? 'text-red-600'
                    : 'text-emerald-700'
                }>
                  {moeda(saldoContasMes)}
                </strong>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-600">Pessoal</span>

                <strong className={
                  saldoPessoalMes < 0
                    ? 'text-red-600'
                    : 'text-purple-700'
                }>
                  {moeda(saldoPessoalMes)}
                </strong>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-600">Cofre</span>

                <strong className={
                  saldoCofreMes < 0
                    ? 'text-red-600'
                    : 'text-amber-700'
                }>
                  {moeda(saldoCofreMes)}
                </strong>
              </div>

              <p className="border-t border-slate-100 pt-3 text-xs text-slate-400">
                Valores destinados no mês menos despesas e retiradas
                registradas no mesmo período. Não representam o saldo
                acumulado de todos os meses.
              </p>
            </div>
          </div>

        </section>

        <section className="mt-8 rounded-2xl bg-white p-6 shadow-sm md:p-8">
          <h2 className="text-xl font-bold text-slate-800">
            Seu painel financeiro
          </h2>

          <p className="mt-2 text-slate-500">
            Consulte meses anteriores, compare resultados e acompanhe
            a evolução financeira do negócio.
          </p>
        </section>

        <footer className="mt-8 pb-4 text-center text-sm text-slate-400">
          Financeiro - João
        </footer>

      </div>
    </main>
  )
}
