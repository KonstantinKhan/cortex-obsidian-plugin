export interface IStorageAdapter {
	read(): Promise<string>
}