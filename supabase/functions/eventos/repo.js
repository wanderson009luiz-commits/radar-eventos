// Acesso ao banco com o papel "authenticated" e o id do usuário: o RLS vale também aqui dentro.

/** @param {any} sql cliente npm:postgres */
export function criarRepo(sql) {
  return {
    /** Tudo que a tela precisa para o usuário (eventos.dados_do_usuario). */
    async dados(userId) {
      return await sql.begin(async (tx) => {
        await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub: userId, role: 'authenticated' })}, true)`;
        await tx`set local role authenticated`;
        const [linha] = await tx`select eventos.dados_do_usuario() as d`;
        return linha.d;
      });
    },
  };
}
