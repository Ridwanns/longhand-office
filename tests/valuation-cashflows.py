import sys,unittest,importlib.util
from pathlib import Path
import pandas as pd
spec=importlib.util.spec_from_file_location('collector',Path(__file__).parents[1]/'scripts/collect-valuation-cashflows.py');collector=importlib.util.module_from_spec(spec);spec.loader.exec_module(collector)
class CashFlowChecks(unittest.TestCase):
    def setUp(self):
        self.period=pd.Timestamp('2025-12-31');self.cash=pd.DataFrame({self.period:{'OperatingCashFlow':1000.,'CapitalExpenditure':-200.,'NetIssuancePaymentsOfDebt':100.}});self.income=pd.DataFrame({self.period:{'DilutedAverageShares':100.}})
    def test_signed_components(self):
        r=collector.project_cashflow(self.cash,self.income,self.period,'USD');self.assertEqual((r['cfo']+r['capex']+r['netBorrowing'])/r['dilutedAverageShares'],9.)
    def test_missing_debt_is_not_zero(self):
        with self.assertRaises(ValueError):collector.project_cashflow(self.cash.drop('NetIssuancePaymentsOfDebt'),self.income,self.period,'USD')
    def test_direct_method_total_is_operating_cash_flow(self):
        direct=self.cash.rename(index={'OperatingCashFlow':'CashFlowsfromusedinOperatingActivitiesDirect'})
        result=collector.project_cashflow(direct,self.income,self.period,'IDR')
        self.assertEqual(result['cfo'],1000.)
        self.assertEqual(result['cfoField'],'CashFlowsfromusedinOperatingActivitiesDirect')
    def test_conflicting_totals_reject(self):
        self.cash.loc['CashFlowsfromusedinOperatingActivitiesDirect',self.period]=900.
        with self.assertRaisesRegex(ValueError,'Conflicting'):collector.project_cashflow(self.cash,self.income,self.period,'USD')
    def test_incomplete_statements_identify_missing_fields(self):
        self.income.loc['DilutedAverageShares',self.period]=float('nan')
        with self.assertRaisesRegex(ValueError,'DilutedAverageShares'):collector.project_cashflow(self.cash,self.income,self.period,'USD')
        with self.assertRaisesRegex(ValueError,'NetIssuancePaymentsOfDebt'):collector.project_cashflow(self.cash.drop('NetIssuancePaymentsOfDebt'),self.income,self.period,'USD')
    def test_positive_capex_rejects(self):
        self.cash.loc['CapitalExpenditure',self.period]=200.
        with self.assertRaises(ValueError):collector.project_cashflow(self.cash,self.income,self.period,'USD')
    def test_different_share_period_rejects(self):
        with self.assertRaises(ValueError):collector.project_cashflow(self.cash,self.income.rename(columns={self.period:pd.Timestamp('2024-12-31')}),self.period,'USD')
if __name__=='__main__':unittest.main()
