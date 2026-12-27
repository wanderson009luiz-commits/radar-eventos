// Acesso ao banco com o papel "authenticated" e o id do usuário: o RLS vale também aqui dentro.

/** Todas as operações do criarRepo, abrindo a conexão só no primeiro pedido. É o que a função publica usa. */
export function repoSobDemanda(conexao) {
  return Object.fromEntries(Object.keys(criarRepo(null)).map((nome) => [nome, (...args) => criarRepo(conexao())[nome](...args)]));
}

/** @param {any} sql cliente npm:postgres */
export function criarRepo(sql) {
  const comoUsuario = (userId, fn) => sql.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: userId, role: 'authenticated' })}, true)`;
    await tx`set local role authenticated`;
    return await fn(tx);
  });
  return {
    /** Tudo que a tela precisa para o usuário (eventos.dados_do_usuario). */
    async dados(userId) {
      return await comoUsuario(userId, async (tx) => {
        const [linha] = await tx`select eventos.dados_do_usuario() as d`;
        return linha.d;
      });
    },
    /** Tira um achado da lista deste usuário. Repetir não faz nada. */
    async ocultar(userId, achadoId) {
      await comoUsuario(userId, (tx) => tx`insert into eventos.achados_ocultos (user_id, achado_id) values (${userId}, ${achadoId}) on conflict do nothing`);
    },
    /** Desfaz o ocultar. */
    async mostrar(userId, achadoId) {
      await comoUsuario(userId, (tx) => tx`delete from eventos.achados_ocultos where user_id = ${userId} and achado_id = ${achadoId}`);
    },
  };
}
