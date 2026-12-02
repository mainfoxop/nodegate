/**
 * Conteúdo das páginas de solução (/solucoes/*) e dos guias (/guias/*).
 * Tudo aqui vira página estática, entra no sitemap e é linkado entre si — mantenha os fatos alinhados com o produto.
 */

export type Shot = { src: string; badge: string; alt: string };
export type Item = { t: string; d: string };
export type IconName =
  | 'Megaphone' | 'LayoutGrid' | 'FolderTree' | 'Terminal' | 'WifiOff' | 'Eye' | 'Boxes' | 'Download' | 'RefreshCw'
  | 'ShoppingCart' | 'Lock' | 'KeyRound' | 'LifeBuoy' | 'Users' | 'History' | 'BadgeDollarSign' | 'Zap' | 'Router' | 'MonitorPlay';

export type Solution = {
  slug: string;
  /** <title> e descrição para buscadores. */
  title: string;
  description: string;
  /** Nome curto, usado em menus e cartões. */
  name: string;
  kicker: string;
  h1: string;
  highlight: string;
  sub: string;
  shot: Shot;
  pains: Item[];
  features: (Item & { icon: IconName })[];
  /** Plano sugerido para o perfil + uma frase de contexto. */
  plan: { id: 'solo' | 'team' | 'pro'; why: string };
  faq: [string, string][];
  guides: string[];
};

export type Guide = {
  slug: string;
  title: string;
  description: string;
  h1: string;
  minutes: number;
  published: string; // ISO
  intro: string;
  sections: { h: string; p: string[]; list?: string[] }[];
  /** Página de solução que fecha o guia (CTA). */
  solution: string;
};

const SHOTS = {
  mural: { src: '/shots/mural.jpg', badge: 'app.nodegate.com.br/painel/mural', alt: 'Mural do NodeGate com várias telas de clientes ao vivo lado a lado' },
  aparelhos: { src: '/shots/aparelhos.jpg', badge: 'app.nodegate.com.br/painel/aparelhos', alt: 'Painel do NodeGate com a lista de aparelhos, status online e offline e miniaturas das telas' },
  remoto: { src: '/shots/remoto.jpg', badge: 'app.nodegate.com.br/painel/remoto', alt: 'Sessão de acesso remoto do NodeGate controlando um aparelho em tempo real' },
} satisfies Record<string, Shot>;

export const SOLUTIONS: Solution[] = [
  {
    slug: 'sinalizacao-digital',
    title: 'Acesso remoto para as telas da sua mídia indoor',
    description: 'Acesso remoto e manutenção à distância para as TVs e TV Boxes da sua rede de mídia indoor e sinalização digital. Funciona junto com o player que você já usa. Teste grátis por 5 dias.',
    name: 'Mídia indoor e sinalização digital',
    kicker: 'Acesso remoto · Mídia indoor · Sinalização digital',
    h1: 'Acesso remoto para as telas da sua',
    highlight: 'mídia indoor',
    sub: 'O NodeGate não é um player nem um sistema de conteúdo: ele dá acesso remoto às TVs e TV Boxes dos seus pontos. Veja qual tela travou, apagou ou saiu do conteúdo e resolva à distância — junto com o player que você já usa, sem mandar técnico.',
    shot: SHOTS.mural,
    pains: [
      { t: 'Tela parada e ninguém avisa', d: 'O anunciante paga pela exibição, mas a TV está no menu do sistema, numa tela de erro ou desligada — e você só descobre quando o cliente reclama.' },
      { t: 'Visita técnica para tudo', d: 'Trocar o Wi-Fi, reabrir o player, atualizar o app ou reiniciar a TV Box vira deslocamento, custo e dia perdido.' },
      { t: 'Pontos espalhados e sem controle', d: 'Academias, condomínios, lojas e clínicas em vários bairros e cidades, cada um com um aparelho diferente e ninguém sabe o estado de cada um.' },
    ],
    features: [
      { icon: 'LayoutGrid', t: 'Mural de telas ao vivo', d: 'Dezenas de telas lado a lado, em grade de 2 a 6 colunas, atualizando sozinhas. Ideal para deixar aberto na parede de monitores da operação.' },
      { icon: 'WifiOff', t: 'Online e offline na hora', d: 'O painel mostra quais pontos estão conectados e quais caíram, com a última vez que cada aparelho foi visto. O app volta a se conectar sozinho quando a TV religa.' },
      { icon: 'MonitorPlay', t: 'Controle total à distância', d: 'Abra a tela do ponto, navegue com mouse e teclado e coloque o player de volta no ar em poucos cliques.' },
      { icon: 'FolderTree', t: 'Organize por cliente ou região', d: 'Agrupe os pontos por anunciante, rede, bairro ou cidade e encontre qualquer tela por nome, modelo, IP ou tag.' },
      { icon: 'Terminal', t: 'Manutenção sem visita', d: 'Reabra o player, ajuste o Wi-Fi e as configurações, desinstale apps e use o terminal — tudo à distância.' },
      { icon: 'Users', t: 'Equipe com permissões', d: 'Técnicos, operadores e até o seu cliente podem acessar só os grupos que você liberar, com tudo registrado na auditoria.' },
    ],
    plan: { id: 'pro', why: 'Redes de mídia indoor costumam ter dezenas de pontos e uma equipe pequena de operação. O Pro cobre até 200 telas no painel e 5 acessos simultâneos; para começar com menos pontos, o Team atende até 50.' },
    faq: [
      ['O NodeGate é um software de mídia indoor?', 'Não. O NodeGate não cria playlists nem exibe conteúdo — para isso você continua usando o seu player ou CMS. Ele é uma ferramenta de acesso remoto e manutenção: roda ao lado do player e deixa você ver e controlar o aparelho inteiro à distância para resolver o que der errado.'],
      ['Funciona com o player de mídia que eu já uso?', 'Sim. Como o NodeGate dá acesso ao aparelho inteiro, você consegue abrir, fechar e reconfigurar qualquer app que estiver na tela, seja qual for o player.'],
      ['Funciona em TV Box sem root?', 'Sim. O app usa a captura de tela e a acessibilidade do Android, que funcionam na grande maioria dos aparelhos a partir do Android 7. Com root, o controle fica ainda mais completo.'],
      ['Preciso configurar o roteador de cada ponto?', 'Não. O aparelho se conecta para fora pela internet comum — Wi-Fi, cabo ou 4G — então não é preciso abrir portas nem mexer na rede do estabelecimento.'],
      ['Quanto de internet o NodeGate consome no ponto?', 'Fora das sessões, praticamente nada. Durante um acesso remoto, entre 0,5 e 2,5 Mbps na qualidade automática.'],
      ['Posso dar acesso ao meu cliente anunciante?', 'Pode. Crie um usuário observador ou técnico e limite o acesso aos grupos daquele cliente. Cada sessão fica registrada na auditoria.'],
      ['Pago licença por tela?', 'Não. Você paga por técnico e por acessos simultâneos. O aparelho no ponto só instala o app NodeGate, que é gratuito.'],
    ],
    guides: ['o-que-e-sinalizacao-digital', 'como-monitorar-telas-de-midia-indoor', 'como-gerenciar-tv-box-remotamente'],
  },
  {
    slug: 'tv-box',
    title: 'Acesso remoto e gestão de TV Box e Android TV',
    description: 'Acesse, controle e faça manutenção em TV Boxes e Android TVs de qualquer lugar, sem root e sem abrir portas. Gerencie dezenas ou centenas de aparelhos em um painel.',
    name: 'Frotas de TV Box e Android TV',
    kicker: 'TV Box · Android TV',
    h1: 'Gerencie suas TV Boxes',
    highlight: 'de qualquer lugar',
    sub: 'Veja a tela, controle com mouse e teclado e faça manutenção em TV Boxes e Android TVs à distância — de um aparelho a centenas, em várias cidades.',
    shot: SHOTS.aparelhos,
    pains: [
      { t: 'Controle remoto não chega lá', d: 'A TV Box está atrás de um painel, no teto ou em outra cidade. Qualquer ajuste depende de alguém ir até o aparelho.' },
      { t: 'Ninguém no local para ajudar', d: 'O aparelho está num ponto sem equipe técnica, e explicar por telefone como mexer no menu da TV Box raramente funciona.' },
      { t: 'Sem saber o que está ligado', d: 'Sem um painel central, não dá para saber quais aparelhos estão online, qual versão estão rodando ou quem mexeu por último.' },
    ],
    features: [
      { icon: 'MonitorPlay', t: 'Tela ao vivo e controle', d: 'Vídeo H.264 acelerado por hardware, que se ajusta à internet do ponto. Navegue como se estivesse com o controle na mão.' },
      { icon: 'Download', t: 'Reconecta sozinho', d: 'Depois de uma queda de energia ou reinício, o app volta a se conectar automaticamente. Você não perde o acesso.' },
      { icon: 'RefreshCw', t: 'Manutenção à distância', d: 'Abra e feche apps, mude configurações, desinstale o que não deveria estar lá e use o terminal quando precisar ir mais fundo.' },
      { icon: 'Boxes', t: 'Ações em massa', d: 'Selecione vários aparelhos para atualizar as miniaturas, reiniciar, mover de grupo ou aplicar tags de uma vez.' },
      { icon: 'Router', t: 'Sem abrir portas', d: 'O aparelho se conecta para fora: funciona atrás de qualquer roteador, em Wi-Fi, cabo ou 4G.' },
      { icon: 'History', t: 'Auditoria de tudo', d: 'Cada sessão e cada comando fica registrado com quem, quando e de onde.' },
    ],
    plan: { id: 'team', why: 'Para uma frota de até 50 aparelhos e uma equipe de até 5 pessoas, o Team é o ponto de partida. Frotas maiores vão para o Pro, com até 200 aparelhos.' },
    faq: [
      ['Quais aparelhos são compatíveis?', 'TV Boxes, Android TVs, celulares e tablets com Android 7 ou superior, além de computadores com Windows 10 e 11.'],
      ['Precisa de root?', 'Não. Sem root você já vê a tela e controla o aparelho usando os recursos de captura e acessibilidade do Android. Com root, o controle fica ainda mais completo — por exemplo, reiniciar o aparelho pelo painel.'],
      ['Como instalo o app na TV Box?', 'Na TV, abra o navegador ou o app Downloader e digite nodegate.com.br/apk. Depois, gere um código no painel e digite no aparelho para vinculá-lo à sua conta.'],
      ['O app continua funcionando depois que a TV reinicia?', 'Sim. O NodeGate volta a se conectar sozinho quando o aparelho liga, para você não perder o acesso depois de uma queda de energia.'],
      ['Alguém precisa aceitar na tela?', 'Você escolhe: acesso não assistido com senha, código único ou confirmação na tela do aparelho a cada acesso.'],
    ],
    guides: ['como-gerenciar-tv-box-remotamente', 'acesso-remoto-android-sem-root', 'acesso-remoto-sem-abrir-portas'],
  },
  {
    slug: 'totens-e-pdv',
    title: 'Acesso remoto para totens, quiosques e PDV',
    description: 'Destrave totens de autoatendimento, cardápios digitais e caixas à distância. Reabra o app, ajuste configurações e resolva problemas sem parar a operação. Teste grátis por 5 dias.',
    name: 'Totens, quiosques e PDV',
    kicker: 'Totens · Autoatendimento · PDV',
    h1: 'Totem travado não pode',
    highlight: 'esperar o técnico',
    sub: 'Acesse totens de autoatendimento, cardápios digitais, quiosques e caixas em segundos, veja o que o cliente está vendo e coloque a operação de volta no ar sem sair da sua mesa.',
    shot: SHOTS.remoto,
    pains: [
      { t: 'Fila parada, venda perdida', d: 'Cada minuto de totem travado é cliente desistindo. Esperar uma visita técnica custa caro.' },
      { t: 'Equipe da loja não é técnica', d: 'Explicar por telefone para alguém da loja reiniciar um app ou mexer numa configuração raramente dá certo.' },
      { t: 'Muitas lojas, pouca gente', d: 'A mesma equipe de suporte cuida de vários pontos, e o deslocamento consome o dia inteiro.' },
    ],
    features: [
      { icon: 'Zap', t: 'Acesso em segundos', d: 'Clique em "Acessar" e veja a tela do totem na hora, com mouse, teclado e atalhos do sistema.' },
      { icon: 'RefreshCw', t: 'Destrave na hora', d: 'Feche e reabra o app travado, ajuste configurações e reinicie o computador do totem à distância.' },
      { icon: 'KeyRound', t: 'Acesso não assistido', d: 'Defina uma senha no aparelho e entre sem depender de ninguém na loja — ou exija confirmação na tela, se preferir.' },
      { icon: 'FolderTree', t: 'Organizado por loja', d: 'Agrupe totens e caixas por loja ou região e encontre qualquer um por nome, IP ou tag.' },
      { icon: 'Lock', t: 'Seguro para o varejo', d: 'Conexões criptografadas, tickets que expiram em segundos, 2FA e aviso de sessão na tela do aparelho.' },
      { icon: 'History', t: 'Auditoria completa', d: 'Saiba quem acessou cada totem, quando e o que foi feito.' },
    ],
    plan: { id: 'team', why: 'Uma rede com algumas lojas e uma equipe de suporte enxuta costuma caber no Team: até 50 aparelhos e 2 acessos simultâneos. Redes maiores vão para o Pro.' },
    faq: [
      ['Funciona em totens Windows e Android?', 'Sim. O NodeGate tem app para Android 7 ou superior e para Windows 10 e 11. No Windows, ele roda como serviço e funciona até na tela de login.'],
      ['Preciso de alguém na loja para aceitar o acesso?', 'Não, se você configurar o acesso não assistido com senha. Se preferir, dá para exigir a confirmação na tela a cada acesso.'],
      ['E se o totem estiver numa rede corporativa fechada?', 'O aparelho se conecta para fora pela internet comum, sem precisar abrir portas no firewall da loja.'],
      ['O cliente na frente do totem vê que alguém está acessando?', 'Sim. O NodeGate mostra um aviso de sessão na tela do aparelho enquanto alguém estiver conectado.'],
    ],
    guides: ['acesso-remoto-sem-abrir-portas', 'como-escolher-software-de-acesso-remoto'],
  },
  {
    slug: 'suporte-remoto',
    title: 'Acesso remoto para técnicos, assistências e TI',
    description: 'Atenda seus clientes à distância com acesso por senha, código único ou confirmação na tela. Você paga por técnico — o aparelho atendido nunca precisa de licença.',
    name: 'Técnicos, assistências e TI',
    kicker: 'Assistências · Software houses · TI',
    h1: 'Atenda seus clientes',
    highlight: 'sem sair do lugar',
    sub: 'Vincule o computador, celular ou TV do cliente uma vez e conecte em segundos sempre que ele precisar. Você paga por técnico — o aparelho atendido nunca precisa de licença.',
    shot: SHOTS.remoto,
    pains: [
      { t: 'Licença por aparelho pesa', d: 'Em muitas ferramentas, cada computador ou sessão conta na conta. Quem atende muitos clientes paga caro.' },
      { t: 'Cliente não acha o ID', d: 'Explicar por telefone onde está o número de acesso e a senha toma metade do atendimento.' },
      { t: 'Sem registro do que foi feito', d: 'Quando o cliente pergunta quem mexeu e quando, não há histórico para mostrar.' },
    ],
    features: [
      { icon: 'KeyRound', t: 'Vinculou, acessou', d: 'O aparelho fica na sua lista. Na próxima vez, é só clicar em Acessar — com senha, código único ou confirmação na tela.' },
      { icon: 'BadgeDollarSign', t: 'Preço por técnico', d: 'Você paga pelos técnicos e acessos simultâneos do seu plano. O aparelho do cliente instala o app de graça.' },
      { icon: 'MonitorPlay', t: 'Windows, Android e TV', d: 'Um só painel para computadores, celulares, tablets, TV Boxes e Android TVs.' },
      { icon: 'Users', t: 'Equipe com permissões', d: 'Donos, administradores, técnicos e observadores, cada um limitado aos grupos certos.' },
      { icon: 'History', t: 'Histórico de atendimento', d: 'Cada sessão fica registrada com quem, quando e de onde — de 30 dias a 1 ano, conforme o plano.' },
      { icon: 'Eye', t: 'Gravação e captura de tela', d: 'Grave a sessão no seu navegador ou capture a tela para documentar o atendimento.' },
    ],
    plan: { id: 'solo', why: 'O técnico autônomo começa no Solo: 1 técnico, 1 acesso por vez e até 10 aparelhos vinculados. Para equipes, o Team tem 5 técnicos e até 50 aparelhos.' },
    faq: [
      ['O cliente precisa criar conta?', 'Não. Ele só instala o app NodeGate, que é gratuito. Você gera um código no painel, o cliente digita no aparelho e pronto: ele aparece na sua lista.'],
      ['Cada aparelho do cliente conta no meu plano?', 'Sim: cada aparelho vinculado conta no limite do plano (10 no Solo, 50 no Team, 200 no Pro). Remova os que você não atende mais para liberar espaço.'],
      ['Funciona no Windows na tela de login?', 'Sim. No Windows 10 e 11 o NodeGate instala como serviço, funciona na tela de login e reinicia junto com o computador.'],
      ['Quantos atendimentos posso fazer?', 'Sessões ilimitadas dentro do seu plano. O limite é de quantos aparelhos a equipe acessa ao mesmo tempo.'],
    ],
    guides: ['como-escolher-software-de-acesso-remoto', 'acesso-remoto-sem-abrir-portas'],
  },
  {
    slug: 'alternativa-anydesk-teamviewer',
    title: 'Alternativa ao AnyDesk e ao TeamViewer',
    description: 'Procurando uma alternativa ao AnyDesk ou ao TeamViewer mais simples e com preço por técnico? Conheça o NodeGate: acesso remoto para Windows, Android e TV Box. Teste grátis.',
    name: 'Alternativa ao AnyDesk e TeamViewer',
    kicker: 'Comparativo',
    h1: 'A alternativa ao AnyDesk e TeamViewer',
    highlight: 'pensada para quem cuida de muitas telas',
    sub: 'Acesso remoto para Windows, Android e TV Box com painel de frota, mural de telas e preço por técnico — sem licença para o aparelho atendido.',
    shot: SHOTS.aparelhos,
    pains: [
      { t: 'Feito para acessar um PC por vez', d: 'Ferramentas tradicionais são ótimas para um atendimento pontual, mas não foram pensadas para acompanhar dezenas de TVs e totens.' },
      { t: 'Android TV como segunda classe', d: 'Em TV Box e Android TV, muitas soluções exigem módulos extras, root ou simplesmente não funcionam bem.' },
      { t: 'Custo que cresce com a operação', d: 'Quando o preço depende de aparelhos ou sessões, cada novo cliente aumenta a conta.' },
    ],
    features: [
      { icon: 'LayoutGrid', t: 'Painel de frota', d: 'Todos os aparelhos em um lugar, com online e offline, grupos, busca e miniaturas reais das telas.' },
      { icon: 'MonitorPlay', t: 'Android TV de primeira', d: 'O mesmo app para TV, TV Box, celular e tablet Android 7+, sem root.' },
      { icon: 'BadgeDollarSign', t: 'Preço por técnico', d: 'Planos a partir de R$ 47/mês no anual, com o aparelho atendido sem licença.' },
      { icon: 'KeyRound', t: 'Acesso do seu jeito', d: 'Senha não assistida, código único ou confirmação na tela.' },
      { icon: 'History', t: 'Auditoria nativa', d: 'Sessões, comandos e alterações registrados em todos os planos.' },
      { icon: 'Router', t: 'Sem configurar rede', d: 'Funciona atrás de qualquer roteador, sem abrir portas.' },
    ],
    plan: { id: 'team', why: 'Quem migra de outra ferramenta com uma pequena equipe costuma começar no Team: 5 técnicos, 2 acessos simultâneos e até 50 aparelhos configurados.' },
    faq: [
      ['O NodeGate substitui o AnyDesk ou o TeamViewer?', 'Para acesso a computadores Windows e aparelhos Android — inclusive TV Box e Android TV — sim. Hoje o NodeGate não tem app para macOS, Linux ou iOS como aparelho atendido.'],
      ['Preciso pagar licença para cada aparelho?', 'Não. Você paga por técnico e por acessos simultâneos. O aparelho atendido instala o NodeGate de graça.'],
      ['Consigo testar antes de migrar?', 'Sim. São 5 dias grátis com todos os recursos, sem cartão de crédito.'],
      ['Tem versão gratuita?', 'Não há plano gratuito permanente. O teste de 5 dias é completo e, depois, os planos começam em R$ 47/mês no pagamento anual.'],
    ],
    guides: ['como-escolher-software-de-acesso-remoto', 'acesso-remoto-android-sem-root'],
  },
];

export const GUIDES: Guide[] = [
  {
    slug: 'o-que-e-sinalizacao-digital',
    title: 'O que é sinalização digital (digital signage) e mídia indoor',
    description: 'Entenda o que é sinalização digital e mídia indoor, como funciona uma rede de telas, quais equipamentos usar e como manter tudo no ar sem visita técnica.',
    h1: 'O que é sinalização digital e mídia indoor: guia completo',
    minutes: 7,
    published: '2026-10-06',
    intro: 'Sinalização digital — ou digital signage — é o uso de telas para exibir conteúdo programado: propaganda, cardápios, avisos, preços e informações. Quando essas telas ficam em ambientes fechados com público, como academias, elevadores, clínicas e lojas, e o espaço é vendido para anunciantes, o mercado chama de mídia indoor. Neste guia você entende como uma rede dessas funciona e o que é preciso para mantê-la no ar.',
    sections: [
      {
        h: 'Sinalização digital x mídia indoor',
        p: [
          'Os dois termos andam juntos, mas não são iguais. Sinalização digital é a tecnologia: telas, players e software que exibem conteúdo de forma programada. Mídia indoor é um modelo de negócio construído em cima dessa tecnologia: uma empresa instala telas em locais de grande circulação e vende os horários de exibição para anunciantes.',
          'Uma rede de supermercados que mostra ofertas nas próprias TVs usa sinalização digital. Uma empresa que coloca TVs em 80 academias e vende espaço para marcas da região opera mídia indoor.',
        ],
      },
      {
        h: 'Como funciona uma rede de telas',
        p: ['Toda rede de sinalização digital tem quatro peças:'],
        list: [
          'Tela: TV comercial, monitor profissional, painel de LED ou totem.',
          'Player: o aparelho que roda o conteúdo — normalmente uma TV Box Android, uma Android TV, um mini PC Windows ou o próprio sistema da TV.',
          'Software de exibição (CMS): onde você cria as playlists, agenda os horários e envia o conteúdo para os players.',
          'Conectividade: Wi-Fi, cabo ou chip 4G no ponto, para o player receber conteúdo novo.',
        ],
      },
      {
        h: 'Onde a sinalização digital é usada',
        p: ['Os ambientes mais comuns no Brasil são:'],
        list: [
          'Academias, condomínios e elevadores — o clássico da mídia indoor.',
          'Clínicas, consultórios e salas de espera.',
          'Varejo e supermercados, com ofertas e preços dinâmicos.',
          'Restaurantes e fast food, com cardápios digitais.',
          'Empresas, com comunicação interna e indicadores.',
          'Shoppings, aeroportos e rodoviárias.',
        ],
      },
      {
        h: 'O maior problema: manter as telas no ar',
        p: [
          'Montar a rede é a parte fácil. O difícil é garantir que cada tela continue exibindo o conteúdo certo todos os dias. Na prática, os problemas mais comuns são o player que trava ou volta para a tela inicial, a queda do Wi-Fi do estabelecimento, uma atualização do sistema que fecha o app, alguém que muda a entrada da TV ou desliga o aparelho da tomada.',
          'Para uma empresa de mídia indoor, tela parada é dinheiro perdido: o anunciante pagou pela exibição. E como os pontos ficam espalhados, cada visita técnica custa deslocamento, tempo e, muitas vezes, um dia inteiro para resolver algo que levaria dois minutos com acesso ao aparelho.',
        ],
      },
      {
        h: 'Monitoramento e acesso remoto',
        p: [
          'É aqui que entra uma ferramenta de acesso remoto e gestão de aparelhos. Ela não substitui o seu software de exibição: roda ao lado dele e permite enxergar e controlar o player de qualquer lugar.',
          'Com ela, a operação consegue ver quais telas estão online e quais caíram, abrir a tela de um ponto para conferir o que está sendo exibido, reabrir o player, trocar uma configuração de rede e corrigir o que alguém mudou no local — tudo do escritório.',
        ],
      },
      {
        h: 'Checklist para começar uma rede de mídia indoor',
        p: ['Antes de instalar o primeiro ponto, defina:'],
        list: [
          'Qual player usar em todos os pontos (padronizar facilita muito a manutenção).',
          'Qual software de exibição vai gerenciar o conteúdo.',
          'Como o ponto vai se conectar: Wi-Fi do local, cabo ou 4G próprio.',
          'Como você vai saber que uma tela saiu do ar — antes do anunciante.',
          'Como vai resolver problemas sem visita técnica.',
          'Como vai organizar os pontos por cliente, rede ou região.',
        ],
      },
    ],
    solution: 'sinalizacao-digital',
  },
  {
    slug: 'como-monitorar-telas-de-midia-indoor',
    title: 'Como monitorar telas de mídia indoor à distância',
    description: 'Passo a passo para monitorar a sua rede de telas de mídia indoor: saber qual tela caiu, conferir o que está no ar e resolver problemas sem sair do escritório.',
    h1: 'Como monitorar as telas da sua mídia indoor à distância',
    minutes: 6,
    published: '2026-10-06',
    intro: 'Se você opera uma rede de telas, já passou por isso: o anunciante liga dizendo que a propaganda não está passando e você nem sabia que a tela tinha caído. Monitorar a rede à distância resolve esse problema — e transforma a manutenção de reativa em preventiva.',
    sections: [
      {
        h: 'O que significa monitorar uma rede de telas',
        p: ['Monitorar não é só saber se o aparelho está ligado. Na prática, você precisa responder a três perguntas, a qualquer momento:'],
        list: [
          'O player está conectado à internet?',
          'A tela está mostrando o conteúdo certo — e não um menu, uma mensagem de erro ou uma tela preta?',
          'Se algo está errado, consigo resolver daqui?',
        ],
      },
      {
        h: '1. Coloque um agente em cada player',
        p: [
          'O primeiro passo é instalar em cada player um app de gestão remota que se conecte a um painel central. Ele precisa funcionar no tipo de aparelho que você usa — em mídia indoor, quase sempre TV Box Android, Android TV ou mini PC Windows — e voltar a se conectar sozinho quando o aparelho reinicia ou a internet volta.',
          'Prefira soluções que não exigem abrir portas no roteador do estabelecimento: você raramente tem acesso à rede do local.',
        ],
      },
      {
        h: '2. Organize os pontos',
        p: [
          'Com dezenas de telas, a organização faz diferença. Agrupe os pontos por anunciante, rede de clientes, bairro ou cidade, e dê nomes que digam onde a tela está ("Academia Centro — recepção"). Tags ajudam a filtrar por modelo de aparelho ou tipo de contrato.',
        ],
      },
      {
        h: '3. Use um mural de telas',
        p: [
          'O jeito mais rápido de conferir a rede é ver todas as telas ao mesmo tempo. Um mural com miniaturas atualizadas a cada poucos segundos mostra, num relance, qual ponto está fora do conteúdo. Muitas operações deixam o mural aberto numa TV na parede do escritório.',
        ],
      },
      {
        h: '4. Acompanhe online e offline',
        p: [
          'Um aparelho offline normalmente significa queda de energia, Wi-Fi do local fora do ar ou alguém que desligou da tomada. Saber a última vez que cada player foi visto ajuda a separar uma queda rápida de um problema que exige contato com o estabelecimento.',
        ],
      },
      {
        h: '5. Resolva à distância',
        p: ['Quando encontrar uma tela com problema, abra uma sessão remota e corrija na hora. Os casos mais comuns que se resolvem sem visita:'],
        list: [
          'Player fechado ou travado: reabrir o app.',
          'Conteúdo desatualizado: forçar a sincronização no próprio player.',
          'Wi-Fi trocado no local: reconectar à rede certa.',
          'Configuração alterada por alguém no local: desfazer.',
          'Entrada da TV ou app errado na tela: voltar para o player.',
        ],
      },
      {
        h: '6. Registre tudo',
        p: [
          'Guarde o histórico de quem acessou cada tela e o que foi feito. Além de ajudar a equipe, o registro serve de comprovação para o anunciante e para os donos dos pontos.',
        ],
      },
    ],
    solution: 'sinalizacao-digital',
  },
  {
    slug: 'como-gerenciar-tv-box-remotamente',
    title: 'Como gerenciar TV Box remotamente: guia prático',
    description: 'Aprenda a acessar e gerenciar TV Boxes e Android TVs à distância: ver a tela, controlar e fazer manutenção sem ir até o aparelho — sem root e sem abrir portas.',
    h1: 'Como gerenciar TV Box remotamente',
    minutes: 6,
    published: '2026-10-06',
    intro: 'TV Boxes Android são baratas, versáteis e estão em todo lugar: sinalização digital, cardápios, salas de espera e IPTV corporativa. O problema aparece quando você tem várias delas e cada ajuste exige ir até o aparelho. Este guia mostra como gerenciar TV Boxes à distância.',
    sections: [
      {
        h: 'O que dá para fazer remotamente numa TV Box',
        p: ['Com o app certo, praticamente tudo o que você faria com o controle na mão:'],
        list: [
          'Ver a tela ao vivo.',
          'Navegar com mouse e teclado, como se fosse o controle remoto.',
          'Abrir, fechar e reconfigurar apps.',
          'Mudar configurações do sistema, como Wi-Fi e tela.',
          'Desinstalar apps e conferir o que está instalado.',
          'Usar o terminal para tarefas avançadas.',
        ],
      },
      {
        h: 'Com root ou sem root?',
        p: [
          'A partir do Android 7, o sistema oferece APIs de captura de tela e de acessibilidade que permitem ver e controlar o aparelho sem root. Isso cobre a grande maioria das TV Boxes e Android TVs do mercado.',
          'Com root, alguns controles ficam ainda mais completos — reiniciar o aparelho pelo painel, por exemplo —, mas rootear aparelhos em escala dá trabalho e pode trazer riscos de segurança. Para a maioria das operações, sem root é suficiente.',
        ],
      },
      {
        h: 'Passo a passo para configurar',
        p: ['Usando o NodeGate como exemplo:'],
        list: [
          'Na TV Box, abra o navegador ou o app Downloader e digite nodegate.com.br/apk.',
          'Instale o app e conceda as permissões de captura de tela e acessibilidade.',
          'No painel, vá em Aparelhos e clique em "Adicionar aparelho" para gerar um código.',
          'Digite o código na TV Box. Ela aparece na sua conta na hora.',
          'Defina como o acesso vai funcionar: senha não assistida, código único ou confirmação na tela.',
        ],
      },
      {
        h: 'Dicas para gerenciar uma frota',
        p: ['Quando o número de aparelhos cresce, alguns cuidados economizam muito tempo:'],
        list: [
          'Padronize o modelo de TV Box sempre que possível.',
          'Dê nomes que digam onde o aparelho está.',
          'Agrupe por cliente, loja ou cidade.',
          'Mantenha o app do player na mesma versão em toda a frota.',
          'Configure o acesso não assistido para não depender de ninguém no local.',
        ],
      },
      {
        h: 'E a internet do ponto?',
        p: [
          'O acesso remoto precisa de internet, mas não de muita: fora das sessões o consumo é praticamente zero, e durante um acesso fica entre 0,5 e 2,5 Mbps na qualidade automática. Como o aparelho se conecta para fora, não é preciso abrir portas no roteador do local — funciona em Wi-Fi, cabo ou 4G.',
        ],
      },
    ],
    solution: 'tv-box',
  },
  {
    slug: 'acesso-remoto-android-sem-root',
    title: 'Acesso remoto em Android sem root: como funciona',
    description: 'Entenda como é possível ver e controlar celulares, tablets, TV Boxes e Android TVs à distância sem root, quais permissões são usadas e quais os limites.',
    h1: 'Acesso remoto em Android sem root: como funciona',
    minutes: 5,
    published: '2026-10-06',
    intro: 'Durante muito tempo, controlar um Android à distância exigia root. Hoje, o próprio sistema oferece recursos que tornam isso possível sem modificar o aparelho. Entenda como funciona e o que esperar.',
    sections: [
      {
        h: 'As duas permissões que tornam isso possível',
        p: ['O acesso remoto sem root se apoia em dois recursos oficiais do Android:'],
        list: [
          'Captura de tela (MediaProjection): permite que um app transmita o que aparece na tela, com autorização do usuário.',
          'Serviço de acessibilidade: permite que um app execute toques, gestos e navegação em nome do usuário — o mesmo recurso usado por apps de acessibilidade.',
        ],
      },
      {
        h: 'Em quais aparelhos funciona',
        p: [
          'Em celulares, tablets, TV Boxes e Android TVs a partir do Android 7. Alguns fabricantes alteram o sistema e podem limitar um ou outro recurso, mas a grande maioria dos aparelhos funciona normalmente.',
        ],
      },
      {
        h: 'O que muda com root',
        p: [
          'Com root, um app de acesso remoto pode ir além do que o sistema permite para apps comuns — por exemplo, reiniciar o aparelho ou executar comandos de sistema. Para ver a tela, controlar e gerenciar apps, o acesso sem root já atende a grande maioria dos casos.',
        ],
      },
      {
        h: 'E a segurança?',
        p: [
          'Como essas permissões são poderosas, o app precisa ser confiável. Procure ferramentas que criptografem a conexão, deixem você decidir como o acesso acontece (senha, código único ou confirmação na tela), mostrem um aviso no aparelho durante a sessão e registrem tudo o que foi feito.',
        ],
      },
    ],
    solution: 'tv-box',
  },
  {
    slug: 'acesso-remoto-sem-abrir-portas',
    title: 'Acesso remoto sem abrir portas no roteador',
    description: 'Por que você não precisa mais de redirecionamento de portas, IP fixo ou VPN para acessar aparelhos à distância — e como funciona a conexão de saída.',
    h1: 'Acesso remoto sem abrir portas no roteador',
    minutes: 5,
    published: '2026-10-06',
    intro: 'Abrir portas no roteador, contratar IP fixo ou montar uma VPN já foram etapas obrigatórias para acessar um aparelho à distância. Hoje existe um jeito mais simples e mais seguro.',
    sections: [
      {
        h: 'Por que abrir portas é um problema',
        p: ['Redirecionar portas para um aparelho tem vários inconvenientes:'],
        list: [
          'Você precisa ter acesso ao roteador de cada local — algo raro em lojas, academias e condomínios.',
          'Muitas operadoras usam CGNAT, e o aparelho nem tem um IP público para receber conexões.',
          'Uma porta aberta fica exposta a varreduras e ataques na internet.',
          'Cada troca de roteador ou de operadora quebra a configuração.',
        ],
      },
      {
        h: 'Como funciona a conexão de saída',
        p: [
          'Ferramentas modernas invertem a lógica: em vez de você se conectar ao aparelho, o próprio aparelho se conecta para fora, até um servidor de retransmissão. Quando você abre uma sessão, o servidor liga as duas pontas. Para o roteador do local, é um tráfego de saída comum, como abrir um site.',
          'Resultado: funciona atrás de qualquer roteador, em Wi-Fi, cabo ou 4G, e mesmo com CGNAT.',
        ],
      },
      {
        h: 'E a segurança?',
        p: [
          'Como nenhuma porta fica aberta, o aparelho não fica exposto na internet. O que importa passa a ser a segurança da ferramenta: a conexão precisa ser criptografada, o acesso deve exigir autorização (senha, código ou confirmação na tela) e as permissões de quem acessa precisam ser controladas.',
        ],
      },
    ],
    solution: 'suporte-remoto',
  },
  {
    slug: 'como-escolher-software-de-acesso-remoto',
    title: 'Como escolher um software de acesso remoto para a sua empresa',
    description: 'Os critérios que importam na hora de escolher uma ferramenta de acesso remoto: plataformas, modelo de cobrança, acesso não assistido, segurança e gestão de frota.',
    h1: 'Como escolher um software de acesso remoto',
    minutes: 6,
    published: '2026-10-06',
    intro: 'Existem dezenas de ferramentas de acesso remoto, e quase todas fazem o básico: mostrar a tela de outro aparelho. A diferença está no resto. Estes são os critérios que mais pesam para empresas que atendem clientes ou cuidam de muitas telas.',
    sections: [
      {
        h: '1. Quais aparelhos você precisa acessar',
        p: [
          'Liste os sistemas que a sua equipe atende: Windows, Android, Android TV, macOS, Linux, iOS. Muitas ferramentas são excelentes em computadores e fracas em TV Box e Android TV — ou exigem módulos pagos à parte.',
        ],
      },
      {
        h: '2. Como você paga',
        p: [
          'Os modelos mais comuns são por aparelho, por sessão simultânea e por técnico. Para quem atende muitos clientes ou mantém muitas telas, cobrar por aparelho encarece rápido. Cobrar por técnico costuma ser mais previsível: a conta cresce com a sua equipe, não com a base de clientes.',
        ],
      },
      {
        h: '3. Acesso não assistido',
        p: [
          'Se ninguém fica na frente do aparelho — um totem, uma TV de mídia indoor, um servidor —, você precisa de acesso não assistido com senha. Para atendimentos a pessoas, é bom ter também o código único e a confirmação na tela.',
        ],
      },
      {
        h: '4. Gestão de frota',
        p: ['Para dezenas ou centenas de aparelhos, a lista de contatos de um app tradicional não basta. Procure:'],
        list: [
          'Painel com status online e offline.',
          'Grupos por cliente, loja ou região.',
          'Busca por nome, modelo, IP ou tag.',
          'Visualização de várias telas ao mesmo tempo.',
          'Ações em massa.',
        ],
      },
      {
        h: '5. Segurança e auditoria',
        p: ['O mínimo esperado hoje:'],
        list: [
          'Conexão criptografada.',
          'Autenticação em dois fatores para a equipe.',
          'Permissões por usuário e por grupo de aparelhos.',
          'Aviso de sessão na tela do aparelho acessado.',
          'Registro de quem acessou, quando e o que foi feito.',
        ],
      },
      {
        h: '6. Rede e instalação',
        p: [
          'Evite ferramentas que exigem abrir portas ou configurar VPN em cada local. E prefira instalação simples: baixar o app, digitar um código e pronto.',
        ],
      },
    ],
    solution: 'alternativa-anydesk-teamviewer',
  },
];

export const solutionBySlug = (slug: string) => SOLUTIONS.find((s) => s.slug === slug);
export const guideBySlug = (slug: string) => GUIDES.find((g) => g.slug === slug);
