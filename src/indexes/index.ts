import dataSource from '../datasource';
import DummyIndex from './dummy-index';

const dataSourceContextIndex = new DummyIndex(dataSource);

export default dataSourceContextIndex;