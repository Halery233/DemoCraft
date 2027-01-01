type Options = {
  path: string;
  name: string;
};

export async function getRegistryStringKey({ path, name }: Options) {
  try {
    const { HKEY, enumerateValues } = await import('registry-js');
    const entry = enumerateValues(HKEY.HKEY_CURRENT_USER, path).find((value) => {
      return value.name === name;
    });

    if (typeof entry?.data !== 'string') {
      return undefined;
    }

    return entry.data;
  } catch (error) {
    logger.error(error);
    return undefined;
  }
}
