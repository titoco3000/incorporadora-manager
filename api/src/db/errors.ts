const constraintMessages: Record<string, string> = {
	document_company_unique: 'Já existe uma transação com este documento para esta empresa.',
	transaction_type_name_ci_unique: 'Já existe um tipo de transação com este nome.',
	building_name_unique: 'Já existe um imóvel com este nome.',
	building_name_ci_unique: 'Já existe um imóvel com este nome.',
	company_name_unique: 'Já existe uma empresa com este nome.',
	company_name_ci_unique: 'Já existe uma empresa com este nome.',
	whitelist_entry_email_unique: 'Este email já está na whitelist.',
	user_email_unique: 'Já existe um usuário com este email.'
};

const foreignKeyMessages: Record<string, string> = {
	whitelist_entry_added_by_id_user_id_fk: 'Usuário não encontrado. Tente sair e entrar novamente.'
};

export function getDbErrorMessage(error: unknown): string | null {
	const pg = (error as any)?.cause ?? error;
	if (pg?.code === '23505') {
		const constraint = pg.constraint_name ?? pg.constraint;
		return (
			constraintMessages[constraint] ?? 'Registro duplicado: já existe um registro com estes dados.'
		);
	}
	if (pg?.code === '23503') {
		const constraint = pg.constraint_name ?? pg.constraint;
		return (
			foreignKeyMessages[constraint] ??
			'Operação não permitida: este registro possui referências em outros dados.'
		);
	}
	return null;
}
