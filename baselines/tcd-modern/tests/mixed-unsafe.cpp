struct Animal {
  virtual ~Animal() = default;
  int base = 0;
};

struct Cat : Animal {
  int cat = 1;
};

struct Dog : Animal {
  long long padding[2] = {0, 0};
  int dog = 2;
};

int main(int argc, char **) {
  bool choose_cat = argc > 1;
  Animal *animal;
  if (choose_cat)
    animal = new Cat;
  else
    animal = new Dog;

  int result = 0;
  if (!choose_cat) {
    Cat *cat = static_cast<Cat *>(animal);
    result = cat->cat;
  }
  delete animal;
  return result;
}
