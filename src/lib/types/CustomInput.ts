// One option of a 'choice' or 'companyRole' field, and the columns it stands for in the database
export interface Choice {
	label: string;
	set: Record<string, boolean>;
}

export type CustomInputType =
	| 'text'
	| 'obs'
	| 'choice'
	| 'companyRole'
	| 'value'
	| 'number'
	| 'email'
	| 'phone'
	| 'supplier'
	| 'client'
	| 'company'
	| 'date'
	| 'building'
	| 'cnpj'
	| 'transactionType'
	| 'incomeTransactionType'
	| 'expenseTransactionType';
