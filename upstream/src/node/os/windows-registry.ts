type Options = {
  path: string;
  name: string;
};

export async function getRegistryStringKey({ path, name }: Options) {
  try {
    const { HKEY, enumerateValues } = await import('registry-js');
    // registry-js leaves holes in the array for value types it doesn't support (e.g. REG_BINARY, REG_QWORD).
    const values = enumerateValues(HKEY.HKEY_CURRENT_USER, path).filter(Boolean);
    const entry = values.find((value) => {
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
