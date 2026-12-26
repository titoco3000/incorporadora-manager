import type { Choice } from './CustomInput';

export type FormFieldType =
	| 'text'
	| 'choice'
	| 'companyRole'
	| 'obs'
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

export type FormFieldValue = string | object;

export type FormFieldDefinition = {
	name: string;
	type: FormFieldType;
	label?: string;
	size?: number;
	minwidth?: number;
	required?: boolean;
	value?: FormFieldValue;
	postKey?: string;
	choices?: Choice[]; // for 'choice' and 'companyRole'
	when?: (data: Record<string, any>) => boolean; // only asked if true
	allowCreate?: boolean; // supplier and client lists: offer to register what was typed
	onChange?: (value: any) => void;
};
