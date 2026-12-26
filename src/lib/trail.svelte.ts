// The way the person came, for the "Voltar" button at the top of every page.
import { tables, type TableType } from '$lib/tables';

interface Screen {
	key: string; // addresses with the same key are one screen (tabs, filters)
	label: string;
	parent?: string; // where to go back to when opened directly; none for the items of the menu
}

interface Step {
	href: string;
	key: string;
	label: string;
}

const COMPANIES = ['company', 'supplier', 'client', 'contact'];
const STORAGE = 'trail';
const MAX = 20;

export function screenOf(path: string): Screen {
	const [, section, name] = path.split('/');
	if (!section) return { key: '/', label: 'Início' };
	if (section === 'table' && name in tables) {
		if (COMPANIES.includes(name)) return { key: 'companies', label: 'Empresas' };
		const { title } = tables[name as TableType];
		return {
			key: path,
			label: title,
			parent: name === 'transaction-type' ? '/settings' : undefined
		};
	}
	if (section === 'form') {
		if (name === 'income' || name === 'expense') {
			return { key: 'new-transaction', label: 'Novo lançamento', parent: '/table/transaction' };
		}
		if (name in tables) return { key: path, label: 'Cadastro', parent: `/table/${name}` };
	}
	if (section === 'company') {
		return { key: path, label: 'Ficha da empresa', parent: '/table/company' };
	}
	if (section === 'import') {
		return { key: path, label: 'Importar arquivo', parent: '/form/expense' };
	}
	if (section === 'settings') return { key: path, label: 'Configurações' };
	if (section === 'users') return { key: path, label: 'Usuários e acesso', parent: '/settings' };
	if (section === 'ai-cost') return { key: path, label: 'Custo da IA', parent: '/settings' };
	if (section === 'history') return { key: path, label: 'Histórico' };
	return { key: path, label: 'Página', parent: '/' };
}

function saved(): Step[] {
	try {
		return JSON.parse(sessionStorage.getItem(STORAGE) ?? '[]');
	} catch {
		return [];
	}
}

let steps = $state.raw<Step[]>(saved());

function set(next: Step[]) {
	steps = next.slice(-MAX);
	try {
		sessionStorage.setItem(STORAGE, JSON.stringify(steps));
	} catch {
		/* storage blocked: the way back lasts until reload */
	}
}

export const clearTrail = () => set([]);

// `from` is the full address left behind, with its filters.
export function recordStep(from: URL, to: URL) {
	const [left, entered] = [screenOf(from.pathname), screenOf(to.pathname)];
	if (left.key === entered.key) return;
	// Returning to a screen of the way, by any means, forgets what came after it
	const index = steps.findIndex((s) => s.key === entered.key);
	if (index >= 0) set(steps.slice(0, index));
	else set([...steps, { href: from.pathname + from.search, key: left.key, label: left.label }]);
}

export function backFrom(path: string): { href: string; label: string } | null {
	const last = steps.at(-1);
	if (last) return last;
	const { parent } = screenOf(path);
	return parent ? { href: parent, label: screenOf(parent).label } : null;
}
