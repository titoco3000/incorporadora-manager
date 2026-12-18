const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export const formatMoney = (value: unknown): string => currency.format(Number(value ?? 0) || 0);

// For searching and comparing names: 'Água ' matches 'agua'.
export const normalize = (text: string): string =>
	text
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '')
		.toLowerCase()
		.trim();
