  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.topHeader}>
        <View style={styles.headerRow}>
          <TouchableOpacity onPress={() => setDrawerVisible(true)} style={styles.iconBtn}>
            <Menu color="#FFFFFF" size={24} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>دفتر الحسابات</Text>
          <View style={styles.headerActions}>
            <TouchableOpacity
              onPress={() =>
                setSortBy((p) => (p === 'recent' ? 'name' : p === 'name' ? 'balance' : 'recent'))
              }
              style={styles.iconBtn}
            >
              <ArrowUpDown color="#FFFFFF" size={20} />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => navigation.navigate('Settings')} style={styles.iconBtn}>
              <Settings color="#FFFFFF" size={20} />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.currencyBar}>
          {currencies.map((cur) => {
            const active = selectedCurrency?.id === cur.id;
            return (
              <TouchableOpacity
                key={cur.id}
                onPress={() => setSelectedCurrency(cur)}
                style={[styles.currencyChip, active && styles.currencyChipActive]}
              >
                <Text style={[styles.currencyText, active && styles.currencyTextActive]}>
                  {cur.name} ({cur.symbol})
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.searchBox}>
          <Search color="#64748B" size={18} />
          <TextInput
            style={styles.searchInput}
            placeholder="بحث بالاسم أو رقم الهاتف..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <X color="#64748B" size={18} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <View style={styles.tabsWrapper}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <TouchableOpacity
            onPress={() => setSelectedCategory('all')}
            style={[styles.tabItem, selectedCategory === 'all' && styles.tabItemActive]}
          >
            <Text style={[styles.tabText, selectedCategory === 'all' && styles.tabTextActive]}>
              الكل ({accounts.length})
            </Text>
          </TouchableOpacity>
          {categories.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <TouchableOpacity
                key={cat.id}
                onPress={() => setSelectedCategory(cat.id)}
                style={[styles.tabItem, active && styles.tabItemActive]}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{cat.name}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={filteredAccounts}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>لا توجد حسابات مطابقة</Text>
            <Text style={styles.emptySub}>اضغط على زر (+) بالأسفل لإضافة عميل أو عملية جديدة</Text>
          </View>
        }
        renderItem={({ item }) => {
          const isCredit = item.balance > 0;
          const isDebit = item.balance < 0;
          return (
            <TouchableOpacity
              style={styles.accountCard}
              onPress={() =>
                navigation.navigate('AccountDetail', {
                  accountId: item.id,
                  accountName: item.name,
                })
              }
              onLongPress={() => handleAccountLongPress(item)}
            >
              <View style={styles.accountRight}>
                <Text style={styles.accountName}>{item.name}</Text>
                <View style={styles.accountMetaRow}>
                  <Text style={styles.accountBadge}>{item.category_name || 'عام'}</Text>
                  {item.last_date ? <Text style={styles.accountDate}> • {item.last_date}</Text> : null}
                </View>
              </View>
              <View style={styles.accountLeft}>
                <Text
                  style={[
                    styles.balanceAmount,
                    isCredit ? styles.creditColor : isDebit ? styles.debitColor : styles.zeroColor,
                  ]}
                >
                  {formatNum(item.balance)}
                </Text>
                <Text
                  style={[
                    styles.balanceLabel,
                    isCredit ? styles.creditColor : isDebit ? styles.debitColor : styles.zeroColor,
                  ]}
                >
                  {isCredit ? 'له' : isDebit ? 'عليه' : 'مصفى'}
                </Text>
              </View>
            </TouchableOpacity>
          );
        }}
      />

      <TouchableOpacity
        style={styles.fab}
        onPress={() => {
          setIsNewClient(accounts.length === 0);
          if (accounts.length > 0 && !selectedAccountId) {
            setSelectedAccountId(accounts[0].id);
          }
          setAddModalVisible(true);
        }}
      >
        <Plus color="#FFFFFF" size={28} />
      </TouchableOpacity>

      <View style={styles.bottomSummary}>
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>إجمالي لك</Text>
          <Text style={[styles.summaryValue, styles.creditColor]}>{formatNum(totalCredit)}</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>إجمالي عليك</Text>
          <Text style={[styles.summaryValue, styles.debitColor]}>{formatNum(totalDebit)}</Text>
        </View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}>
          <Text style={styles.summaryLabel}>الصافي ({selectedCurrency?.symbol})</Text>
          <Text
            style={[
              styles.summaryValue,
              netBalance >= 0 ? styles.creditColor : styles.debitColor,
            ]}
          >
            {formatNum(netBalance)}
          </Text>
        </View>
      </View>

      <Modal visible={addModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>إضافة حركة مالية جديدة</Text>
              <TouchableOpacity onPress={() => setAddModalVisible(false)}>
                <X color="#475569" size={24} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.switchClientRow}>
                <TouchableOpacity
                  style={[styles.switchBtn, !isNewClient && styles.switchBtnActive]}
                  onPress={() => setIsNewClient(false)}
                >
                  <Text style={[styles.switchBtnText, !isNewClient && styles.switchBtnTextActive]}>
                    عميل مسجل
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.switchBtn, isNewClient && styles.switchBtnActive]}
                  onPress={() => setIsNewClient(true)}
                >
                  <UserPlus color={isNewClient ? '#FFFFFF' : '#0F2942'} size={16} />
                  <Text style={[styles.switchBtnText, isNewClient && styles.switchBtnTextActive]}>
                    {' '}عميل جديد
                  </Text>
                </TouchableOpacity>
              </View>

              {isNewClient ? (
                <View>
                  <Text style={styles.inputLabel}>اسم العميل *</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="اكتب اسم العميل..."
                    value={newClientName}
                    onChangeText={setNewClientName}
                  />
                  <Text style={styles.inputLabel}>رقم الهاتف (SMS وواتساب)</Text>
                  <TextInput
                    style={styles.textInput}
                    placeholder="+967770000000"
                    keyboardType="phone-pad"
                    value={newClientPhone}
                    onChangeText={setNewClientPhone}
                  />
                  <Text style={styles.inputLabel}>التصنيف</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 10 }}>
                    {categories.map((cat) => (
                      <TouchableOpacity
                        key={cat.id}
                        onPress={() => setNewClientCategory(cat.id)}
                        style={[styles.catPill, newClientCategory === cat.id && styles.catPillActive]}
                      >
                        <Text
                          style={[
                            styles.catPillText,
                            newClientCategory === cat.id && styles.catPillTextActive,
                          ]}
                        >
                          {cat.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              ) : (
                <View>
                  <Text style={styles.inputLabel}>اختر العميل *</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                    {accounts.map((acc) => (
